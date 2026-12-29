module.exports = () => ({
  work:{}, block_group:[{group:'1학기',blocks:3,pick:2}],
  student:[{student_no:'20101',name:'학생하나'},{student_no:'20102',name:'학생둘'}],
  subject:['물리학','화학'].map((name,i)=>({id:i+1,name,group:'1학기',semester:1,pick:2})),
  section:[
    {id:11,subject_id:1,index:1,block:1,max_size:1},
    {id:12,subject_id:1,index:2,block:2,max_size:1},
    {id:21,subject_id:2,index:1,block:1,max_size:1},
    {id:22,subject_id:2,index:2,block:3,max_size:1},
  ],
  enrollment:[{student_no:'20101',subject_id:1},{student_no:'20101',subject_id:2},{student_no:'20102',subject_id:1}],
  assignment:[
    {student_no:'20101',subject_id:1,section_id:null,recheck:true,was:'이전 과목'},
    {student_no:'20101',subject_id:2,section_id:21},
    {student_no:'20102',subject_id:1,section_id:11},
  ],
});
