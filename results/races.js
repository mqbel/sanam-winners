/* The six races, in the order of the panel's buttons, with what each one starts from. Edits made in the panel are kept in the browser, not here.
   This file is public once uploaded: no phone numbers here. */
const race=(color,winners={})=>({winners,settings:{category:'شوط سنام الرقمي',color,line2:'شوط سنام الرقمي لفئة فرديّة رقميّة '+color}});
const RACES=[
  race('شعل',{
    1:{name:'الهنوف',owner:'يزيد511',entry:'P-E83A7F95',score:97.78},
    2:{name:'سمو رؤية الشعل',owner:'الدسيم',entry:'P-1DAE05E7',score:97.75},
    3:{name:'معروفه',owner:'ابوثايب',entry:'P-EE5821CC',score:96.44}}),
  race('صفر'),
  race('مجاهيم'),
  race('حمر'),
  race('شعل'),
  race('وضح')
];
