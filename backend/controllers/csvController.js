const Student = require('../models/Student');
const { calculateHeuristicPrediction } = require('../utils/heuristicPredictor');
const { memoryStudents, isDbConnected } = require('../utils/dataStore');

const importCSV = async (req, res) => {
  try {
    const { students: rawList } = req.body;

    if (!rawList || !Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ message: 'No student records provided for CSV import.' });
    }

    let successCount = 0;
    let failedCount = 0;
    let highRiskDetected = 0;
    const errors = [];
    const processedStudents = [];

    rawList.forEach((row, index) => {
      const lineNum = index + 1;
      
      // Clean keys and values from potential whitespace/carriage returns
      const cleanRow = {};
      Object.keys(row).forEach(key => {
        const cleanedKey = key.trim().replace(/\r$/, '');
        let val = row[key];
        if (typeof val === 'string') val = val.trim().replace(/\r$/, '');
        cleanRow[cleanedKey] = val;
      });

      const studentId = cleanRow.studentId || cleanRow['Student ID'] || cleanRow['student_id'] || cleanRow['StudentId'] || cleanRow['ID'] || `STU-CSV-${1000 + index}`;
      const name = cleanRow.name || cleanRow['Name'] || cleanRow['student_name'] || cleanRow['Student Name'];
      const department = cleanRow.department || cleanRow['Department'] || cleanRow['dept'] || 'Computer Engineering';
      const semester = Number(cleanRow.semester || cleanRow['Semester'] || cleanRow['sem'] || 1);
      const attendance = Number(cleanRow.attendance || cleanRow['Attendance'] || cleanRow['Attendance %'] || cleanRow['attendance_percentage'] || 75);
      const currentGpa = Number(cleanRow.currentGpa || cleanRow['GPA'] || cleanRow['current_gpa'] || cleanRow['CPI'] || cleanRow['cpi'] || cleanRow['CGPA'] || cleanRow['cgpa'] || 7.0);
      const previousGpa = Number(cleanRow.previousGpa || cleanRow['Previous GPA'] || cleanRow['previous_gpa'] || cleanRow['SPI'] || cleanRow['spi'] || currentGpa);
      const assignmentCompletion = Number(cleanRow.assignmentCompletion || cleanRow['Assignment %'] || cleanRow['assignment_completion'] || 75);

      // Validations
      if (!name) {
        errors.push(`Row ${lineNum}: Student Name missing.`);
        failedCount++;
        return;
      }
      if (isNaN(attendance) || attendance < 0 || attendance > 100) {
        errors.push(`Row ${lineNum}: Attendance (${attendance}) outside valid 0-100% range.`);
        failedCount++;
        return;
      }
      if (isNaN(currentGpa) || currentGpa < 0 || currentGpa > 10) {
        errors.push(`Row ${lineNum}: GPA (${currentGpa}) outside valid 0.0-10.0 scale.`);
        failedCount++;
        return;
      }

      // Calculate ML Risk
      const pred = calculateHeuristicPrediction({
        studentId, name, department, semester, attendance, currentGpa, previousGpa, assignmentCompletion
      });

      if (pred.risk_level === 'High') highRiskDetected++;

      const emailVal = cleanRow.email || cleanRow['Email'] || cleanRow['email_address'] || `${name.toLowerCase().replace(/\s+/g, '.')}@university.edu`;

      const stDoc = {
        _id: `STU-CSV-${Date.now()}-${index}`,
        studentId,
        name,
        email: emailVal,
        department,
        semester,
        attendance,
        currentGpa,
        previousGpa,
        assignmentCompletion,
        lmsActivity: Number(cleanRow.lmsActivity || cleanRow['LMS Activity'] || 65),
        failedSubjects: Number(cleanRow.failedSubjects || cleanRow['Failed Subjects'] || 0),
        backlogCount: Number(cleanRow.backlogCount || cleanRow['Backlogs'] || 0),
        engagementScore: Number(cleanRow.engagementScore || cleanRow['Engagement'] || 70),
        scholarshipStatus: Boolean(cleanRow.scholarshipStatus),
        financialSupportNeeded: Boolean(cleanRow.financialSupportNeeded),
        academicRecords: {
          currentSemester: semester,
          currentCpi: currentGpa,
          currentSpi: previousGpa,
          overallCgpa: currentGpa,
          failedSubjects: Number(cleanRow.failedSubjects || 0),
          backlogCount: Number(cleanRow.backlogCount || 0)
        },
        attendanceRecords: {
          overallAttendance: attendance,
          attendanceTrend: 0
        },
        learningBehavior: {
          lmsActivity: Number(cleanRow.lmsActivity || 65),
          assignmentCompletion,
          engagementScore: Number(cleanRow.engagementScore || 70)
        },
        riskScore: pred.risk_score,
        riskLevel: pred.risk_level,
        lastUpdated: new Date()
      };

      processedStudents.push(stDoc);
      successCount++;
    });

    // Save to DB / Memory
    for (const st of processedStudents) {
      if (isDbConnected()) {
        try {
          await Student.findOneAndUpdate({ studentId: st.studentId }, st, { upsert: true, new: true });
        } catch (err) {
          const existingIdx = memoryStudents.findIndex(m => m.studentId === st.studentId);
          if (existingIdx !== -1) {
            memoryStudents[existingIdx] = { ...memoryStudents[existingIdx], ...st };
          } else {
            memoryStudents.unshift(st);
          }
        }
      } else {
        const existingIdx = memoryStudents.findIndex(m => m.studentId === st.studentId);
        if (existingIdx !== -1) {
          memoryStudents[existingIdx] = { ...memoryStudents[existingIdx], ...st };
        } else {
          memoryStudents.unshift(st);
        }
      }
    }

    return res.json({
      summary: {
        totalRecords: rawList.length,
        successfullyImported: successCount,
        failedRecords: failedCount,
        highRiskDetected,
        errors
      },
      sampleImported: processedStudents.slice(0, 10)
    });
  } catch (error) {
    console.error('importCSV error:', error);
    return res.status(500).json({ message: 'Error processing bulk CSV import: ' + error.message });
  }
};

module.exports = { importCSV };

