const test = require('node:test');
const assert = require('node:assert/strict');
const { ranking, pad } = require('../lib/ranking');
const { promotion } = require('../lib/promotion');
const { exam, attendance } = require('../lib/exam');

function cohort(size) {
  const doc={ work:{grade:3}, student:[], subject:[], enrollment:[], section:[], assignment:[] };
  const rows=[];
  for (const [i,name] of ['물리학','화학','생명과학','미술'].entries()) {
    doc.subject.push({id:i+1,name,group:'1학기',semester:1});
    doc.section.push({id:i+1,subject_id:i+1,index:1});
  }
  for (let i=0;i<size;i++) {
    const no='2'+pad(1+Math.floor(i/30))+pad(1+i%30);
    const name='학생'+String(i+1).padStart(3,'0');
    doc.student.push({student_no:no,name,gender:i%2?'남':'여'});
    for (let t=0;t<4;t++) {
      const year=1+Math.floor(t/2),term=1+t%2;
      rows.push({no,name,year,term,group:'수학',subject:'수학',units:3,key:year+'-'+term,
        grade:1+Math.floor(i*5/size),raw:100-Math.floor(i*60/size),mean:70,sd:16});
    }
    // 성적 상위 1/4이 특정 과목을 함께 고른 경우
    for (const id of [1+i%3,...(i<size/4?[4]:[])]) {
      const e={student_no:no,subject_id:id};
      doc.enrollment.push(e);
      doc.assignment.push({...e,section_id:id});
    }
  }
  return {doc,rows};
}

const spread=values=>Math.max(...values)-Math.min(...values);
for (const [size,count] of [[200,8],[257,9],[300,10]]) {
  test('S35·S49 '+size+'명 진급반과 교시별 전원 대조',async()=>{
    const {doc,rows}=cohort(size);
    const state={}, ranks=ranking({rows});
    const pairs=Array.from({length:12},(_,i)=>doc.student.slice(i*2,i*2+2).map(s=>s.student_no));
    const rules={count,limits:{'1학기 · 미술':[1,2,3,4,5]},pairs};
    const {list,classes}=promotion(doc,ranks,state,'assign',rules);
    const groups=classes.map(n=>list.filter(s=>s.room===n));
    const sizes=groups.map(group=>group.length);
    const males=groups.map(group=>group.filter(s=>s.gender==='남').length);
    const means=groups.map(group=>group.reduce((sum,s)=>sum+s.grade,0)/group.length);
    console.log(size+'명 · 인원 차 '+spread(sizes)+' · 남학생 수 차 '+spread(males)+' · 평균 등급 차 '+spread(means).toFixed(3));
    assert.equal(list.filter(s=>s.problem).length,0);
    assert.ok(list.every(s=>s.allowed.includes(s.room)));
    for(const [a,b] of pairs) assert.notEqual(state.plan[a],state.plan[b]);
    assert.ok(spread(sizes)<=1);
    assert.ok(spread(males)<=1);
    assert.ok(spread(means)<0.15);
    promotion(doc,ranks,state,'apply');
    assert.equal(new Set(doc.student.map(s=>s.new_student_no)).size,size);
    const rooms=['고사실','자습실'].flatMap(kind=>Array.from({length:12},(_,i)=>({name:kind+(i+1),kind,capacity:30})));
    exam(doc,'rooms',{term:1,rooms});
    const dates=doc.subject.map(c=>({date:'2027-05-03',period:c.id===4?2:1,key:c.group+' · '+c.name}));
    const {slots,schedules}=exam(doc,'allocate',dates);
    assert.equal(schedules.length,size);
    assert.ok(schedules.every(s=>s.periods.length===2));
    for(const s of schedules) for(const p of s.periods) {
      const g=slots.find(slot=>slot.id===p.time).groups.find(group=>group.name===p.room);
      assert.equal(g.people[p.seat-1].id,s.id);
    }
    assert.equal(slots.length,2);
    for (const slot of slots) {
      const all=slot.groups.flatMap(g=>g.people);
      assert.equal(all.length,size);
      assert.equal(new Set(all.map(p=>p.no)).size,size);
      for (const g of slot.groups) {
        assert.ok(g.people.length<=g.capacity);
        for(const p of g.people) {
          const subject=doc.enrollment.find(e=>e.student_no===p.id && dates[e.subject_id-1].period===slot.period);
          assert.equal(g.course,subject?dates[subject.subject_id-1].key:'자습');
        }
      }
    }
    for (const kind of ['고사실','자습실']) {
      const book=attendance(slots,kind);
      const expected=slots.flatMap(s=>s.groups.filter(g=>g.kind===kind));
      assert.equal(book.worksheets.length,expected.length+1);
      assert.ok((await book.xlsx.writeBuffer()).length>0);
    }
  });
}
