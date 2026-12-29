// 시간표 계산을 따로 돌려, 짜는 동안에도 화면이 진행을 묻고 '멈추기'를 누를 수 있게 한다 (피그마 162:12103).
const { parentPort, workerData } = require('node:worker_threads');
const { solve } = require('./timetable');

const result = solve(workerData.input, { ...workerData.opts, progress: (p) => parentPort.postMessage({ progress: p }) });
parentPort.postMessage({ result });
