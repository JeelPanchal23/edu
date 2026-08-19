const { spawn, exec } = require('child_process');
const path = require('path');

console.log('----------------------------------------------------');
console.log('🚀 Starting EduShield AI Platform Services...');
console.log('----------------------------------------------------');

const projectRoot = __dirname;

// 1. Backend Server (Port 5000)
const backend = spawn(process.execPath, ['server.js'], {
  cwd: path.join(projectRoot, 'backend'),
  stdio: 'inherit'
});

// 2. Python ML Service (Port 8000)
const pythonExec = path.join(projectRoot, 'ml-service', '.venv', 'Scripts', 'python.exe');
const mlService = spawn(pythonExec, ['-m', 'uvicorn', 'main:app', '--port', '8000'], {
  cwd: path.join(projectRoot, 'ml-service'),
  stdio: 'inherit'
});

// 3. React Frontend Dev Server (Port 3000)
const frontend = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev'], {
  cwd: path.join(projectRoot, 'frontend'),
  stdio: 'inherit',
  shell: true
});

console.log('✅ Services initiated.');
console.log('➜ Express Backend: http://localhost:5000');
console.log('➜ Python ML Service: http://localhost:8000');
console.log('➜ React Frontend: http://localhost:3000');

// Automatically launch default browser / Chrome to http://localhost:3000/
setTimeout(() => {
  console.log('🌐 Opening EduShield AI in your browser...');
  const startCmd = process.platform === 'win32' ? 'start http://localhost:3000/' : 'open http://localhost:3000/';
  exec(startCmd);
}, 2000);
