(() => {
  const cfg=window.KP_CONFIG||{};
  const root=document.getElementById('view-container');
  const sidebar=document.getElementById('sidebar');
  const scrim=document.getElementById('scrim');
  const titles={dashboard:'ภาพรวม',mock:'คลังข้อสอบย้อนหลัง',category:'ฝึกตามหมวดหมู่',simulation:'จำลองสนามจริง',workshop:'Workshop',results:'ผลการสอบ',member:'สมาชิก'};
  let catalog={subject_groups:[],subcategories:[]};
  let examSets=[];
  let aiAvailability={ready:false,sections:[]};
  let aiActiveAttempt=null;
  let viewRequestId=0;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function notify(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.classList.remove('show'),2600);}
  const intro=(title,desc)=>`<div class="page-intro"><div><h2>${title}</h2><p>${desc}</p></div></div>`;
  const panelHead=(title,desc)=>`<div class="panel-head"><div><h3>${title}</h3><p>${desc||''}</p></div></div>`;
  function dashboard(){return `
    <section class="welcome"><div class="welcome-inner"><div class="overline">YOUR NEXT STEP STARTS HERE</div><h2>เตรียมสอบ ก.พ. อย่างเป็นระบบ</h2><p>ทบทวนข้อสอบย้อนหลังด้วย Set Exam และสร้างชุดฝึกได้ตามต้องการใน Workshop</p><div class="welcome-actions"><button class="btn light" data-go="workshop">เริ่ม Workshop</button><button class="btn ghost" data-go="mock">เปิดคลังข้อสอบย้อนหลัง</button></div></div></section>
    <div class="stats"><article class="stat"><div class="stat-top">คะแนนเฉลี่ย</div><div class="stat-value">—</div><div class="stat-foot">รอข้อมูลผลการสอบ</div></article><article class="stat"><div class="stat-top">ชุดข้อสอบที่ทำแล้ว</div><div class="stat-value">0</div><div class="stat-foot">เริ่มฝึกเพื่อบันทึกสถิติ</div></article><article class="stat"><div class="stat-top">เวลาฝึกทั้งหมด</div><div class="stat-value">0 ชม.</div><div class="stat-foot">เวลาฝึกสะสม</div></article><article class="stat"><div class="stat-top">ความคืบหน้า</div><div class="stat-value">0%</div><div class="stat-foot">เป้าหมายการเตรียมสอบ</div></article></div>
    <div class="section-head"><div><h3>เมนูการเตรียมสอบ</h3><p>เลือกใช้งาน Workshop หรือทบทวนข้อสอบย้อนหลัง</p></div></div>
    <div class="quick-grid quick-grid-two"><article class="feature"><div class="feature-icon">✦</div><h3>Workshop</h3><p>เลือกหมวดวิชา จำนวนข้อ และระดับความยาก เพื่อสร้างชุดฝึกจากคลังข้อสอบจริง</p><button class="btn" data-go="workshop">เริ่ม Workshop</button></article><article class="feature"><div class="feature-icon">▤</div><h3>คลังข้อสอบย้อนหลัง • Set Exam</h3><p>เลือกทำข้อสอบจากชุดสอบย้อนหลังที่บันทึกไว้ในฐานข้อมูล</p><button class="btn soft" data-go="mock">ดูข้อสอบย้อนหลัง</button></article></div>
    <div class="dashboard-grid"><section><div class="section-head"><div><h3>กิจกรรมล่าสุด</h3><p>ประวัติการฝึกและผลสอบของคุณ</p></div><button class="text-link" data-go="results">ดูผลการสอบ</button></div><div class="panel"><div class="empty"><strong>ยังไม่มีกิจกรรม</strong>เมื่อเริ่มทำข้อสอบ ประวัติและคะแนนจะปรากฏที่นี่</div></div></section><section><div class="section-head"><div><h3>เป้าหมายการเตรียมสอบ</h3><p>ติดตามแผนการฝึกของคุณ</p></div></div><div class="panel"><div class="score-placeholder"><div class="score-ring">0%</div><p class="muted" style="font-size:10px">ยังไม่ได้ตั้งเป้าหมาย</p><button class="btn soft small" data-go="member">ดูบัญชีสมาชิก</button></div></div></section></div>`;}
  async function fetchCatalog(){
    const base=String(cfg.apiBaseUrl||'').replace(/\/$/,'');
    if(!base)throw new Error('ยังไม่ได้กำหนด API URL');
    const response=await fetch(base+'/api/catalog',{headers:{Accept:'application/json'},credentials:'include'});
    if(!response.ok)throw new Error('API '+response.status);
    const body=await response.json();
    const data=body.data||body;
    return {subject_groups:data.subject_groups||[],subcategories:data.subcategories||[]};
  }
  async function fetchExamSets(){
    const base=String(cfg.apiBaseUrl||'').replace(/\/$/,'');
    if(!base)throw new Error('ยังไม่ได้กำหนด API URL');
    const response=await fetch(base+'/api/exam-sets',{headers:{Accept:'application/json'},credentials:'include'});
    if(!response.ok)throw new Error('API '+response.status);
    const body=await response.json();
    const data=body.data||body;
    return data.exam_sets||[];
  }
  function formatExamDate(value){
    if(!value)return 'ไม่ระบุวันที่';
    const date=new Date(value+'T00:00:00+07:00');
    return Number.isNaN(date.getTime())?esc(value):new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(date);
  }
  function mock(){
    const sets=examSets.filter(set=>set&&set.id!==undefined);
    return intro('คลังข้อสอบย้อนหลัง • Set Exam','แสดงเฉพาะชุดข้อสอบย้อนหลังที่บันทึกไว้ในระบบ ไม่รวม Workshop')+
      (sets.length?'<div class="subject-grid">'+sets.map(set=>{
        const count=Number(set.question_count||0),defaultCount=Math.min(Number(set.default_question_count||50),50);
        return `<article class="panel subject"><span class="badge">${esc(set.session_label||'Set Exam')}</span><h3>${esc(set.title)}</h3><p>${formatExamDate(set.exam_date)} • พ.ศ. ${esc(set.year_be)}</p><div class="subject-meta"><span>จำนวนข้อสอบในชุด</span><strong>${count} ข้อ</strong></div><div class="subject-meta"><span>ประเภท</span><span>ข้อสอบย้อนหลัง</span></div><button class="btn" data-start-set="${esc(set.id)}" data-set-year="${esc(set.exam_year_id)}" data-set-count="${defaultCount}" ${count>=defaultCount?'':'disabled'}>${count>=defaultCount?'เริ่มทำข้อสอบ':'ข้อสอบยังไม่ครบจำนวน'}</button><small class="hint">${set.source_status==='user_supplied_unverified'?'ชุดเริ่มต้นจากไฟล์ผู้ใช้ • แหล่งที่มายังไม่ยืนยัน':''}</small></article>`;
      }).join('')+'</div>':'<div class="panel empty"><strong>ยังไม่มีข้อสอบย้อนหลัง</strong>เมื่อมีการนำเข้าชุด Set Exam แล้ว รายการจะแสดงที่นี่</div>')+
      '<div class="alert info">คลังนี้ใช้สำหรับข้อสอบย้อนหลังจาก Set Exam เท่านั้น</div>';
  }
  function workshop(){
    const subjects=catalog.subcategories||[],available=subjects.filter(x=>Number(x.question_count||0)>0&&x.latest_exam_year_id);
    const selected=available.find(x=>String(x.id)===String(document.getElementById('workshop-subject')?.value))||available[0];
    const options=subjects.map(subject=>{
      const group=(catalog.subject_groups||[]).find(item=>item.id===subject.subject_group_id),count=Number(subject.question_count||0),disabled=count===0||!subject.latest_exam_year_id;
      return `<option value="${esc(subject.id)}" data-year="${esc(subject.latest_exam_year_id||'')}" data-count="${count}" ${disabled?'disabled':''} ${selected&&String(selected.id)===String(subject.id)?'selected':''}>${esc(group?.name||'')}${group?' • ':''}${esc(subject.name)} (${count} ข้อ)${disabled?' • ยังไม่มีข้อสอบ':''}</option>`;
    }).join('');
    return intro('Workshop','สร้างชุดฝึกด้วยตัวเอง โดยเลือกหมวดวิชาจากฐานข้อมูลจริง')+
      `<section class="panel form-panel workshop-panel"><div class="panel-head"><div><h3>สร้างชุดฝึก Workshop</h3><p>เลือกหมวดวิชา จำนวนข้อ และระดับความยาก</p></div><span class="badge">สุ่มจากคลังจริง</span></div><div class="form-grid">
      <div class="field"><label for="workshop-subject">หมวดวิชา</label><select id="workshop-subject" ${available.length?'':'disabled'}><option value="">เลือกหมวดวิชา</option>${options}</select><small class="hint">รายชื่อวิชาดึงจากฐานข้อมูล ไม่สร้างหมวดวิชาใหม่</small></div>
      <div class="field"><label for="workshop-count">จำนวนข้อ</label><select id="workshop-count"><option value="10">10 ข้อ</option><option value="25">25 ข้อ</option><option value="50">50 ข้อ</option></select></div>
      <div class="field"><label for="workshop-difficulty">ระดับความยาก</label><select id="workshop-difficulty"><option value="">ทุกระดับ</option><option value="easy">ง่าย</option><option value="medium">ปานกลาง</option><option value="hard">ยาก</option></select></div></div>
      <div class="subject-meta"><span>จำนวนข้อในหมวดที่เลือก</span><strong id="workshop-available-count">${selected?Number(selected.question_count||0):0} ข้อ</strong></div>
      <div class="form-actions"><button class="btn" id="start-workshop" ${available.length?'':'disabled'}>เริ่ม Workshop</button></div>
      ${available.length?'':'<div class="empty">ยังไม่มีหมวดวิชาที่มีข้อสอบพร้อมใช้งานในฐานข้อมูล</div>'}</section>`;
  }
  function categoryPractice(){
    const subjects=catalog.subcategories||[],available=subjects.filter(x=>Number(x.question_count||0)>0&&x.latest_exam_year_id);
    const options=subjects.map(subject=>{
      const group=(catalog.subject_groups||[]).find(item=>item.id===subject.subject_group_id),count=Number(subject.question_count||0),disabled=count===0||!subject.latest_exam_year_id;
      return `<option value="${esc(subject.id)}" data-year="${esc(subject.latest_exam_year_id||'')}" data-count="${count}" ${disabled?'disabled':''}>${esc(group?.name||'')}${group?' • ':''}${esc(subject.name)} (${count} ข้อ)${disabled?' • ยังไม่มีข้อสอบ':''}</option>`;
    }).join('');
    return intro('ฝึกตามหมวดหมู่','เลือกหมวดวิชาเพื่อฝึกข้อสอบจากคลังข้อสอบจริง')+
      `<section class="panel form-panel"><h3>เลือกหมวดวิชา</h3><div class="form-grid">
      <div class="field"><label for="category-subject">หมวดวิชา</label><select id="category-subject" ${available.length?'':'disabled'}><option value="">เลือกหมวดวิชา</option>${options}</select></div>
      <div class="field"><label for="category-count">จำนวนข้อ</label><select id="category-count"><option value="10">10 ข้อ</option><option value="25">25 ข้อ</option><option value="50">50 ข้อ</option></select></div></div>
      <p class="hint">จำนวนข้อที่มีในหมวด: <strong id="category-available-count">—</strong></p>
      <div class="form-actions"><button class="btn" id="start-category" ${available.length?'':'disabled'}>เริ่มฝึกตามหมวดหมู่</button></div>
      ${available.length?'':'<div class="empty">ยังไม่มีหมวดวิชาที่มีข้อสอบพร้อมใช้งาน</div>'}</section>`;
  }
  function simulation(){
    const sections=aiAvailability.sections||[];
    const sectionCards=sections.map(section=>`<div class="subject-meta"><span>${esc(section.name)}</span><strong>${Number(section.available||0)} / ${Number(section.required||0)} ข้อ</strong></div>`).join('');
    const active=aiActiveAttempt;
    return intro('จำลองสนามจริง','จำลองการสอบ ก.พ. เต็มรูปแบบ 100 ข้อ ใช้เวลา 180 นาที')+
      `<section class="panel form-panel"><div class="panel-head"><div><h3>สนามสอบจำลอง 100 ข้อ</h3><p>ข้อสอบผ่านการตรวจสอบและเผยแพร่โดยผู้ดูแลระบบ</p></div><span class="badge">${aiAvailability.ready?'พร้อมสอบ':'ตรวจสอบคลังข้อสอบ'}</span></div>
      ${sectionCards||'<div class="empty">ยังไม่มีข้อมูลความพร้อมของคลังข้อสอบสนามจำลอง</div>'}
      ${active?`<div class="alert info">คุณมีสนามสอบที่ยังทำไม่เสร็จ สามารถกลับไปทำต่อได้</div><button class="btn" data-resume-ai="${esc(active.id)}">ทำข้อสอบต่อ</button>`:
      `<div class="form-actions"><button class="btn" id="start-full-simulation" ${aiAvailability.ready?'':'disabled'}>เริ่มจำลองสนามจริง</button></div>${aiAvailability.ready?'':'<div class="alert info">ยังเริ่มสอบไม่ได้ เนื่องจากข้อสอบที่ผ่านการอนุมัติยังไม่ครบตามจำนวนที่กำหนด</div>'}`}
      </section>`;
  }
  function results(){return intro('ผลการสอบ','ดูคะแนนย้อนหลัง วิเคราะห์ผลรายวิชา และวางแผนทบทวน')+
    '<div id="results-summary" class="stats"><div class="panel">กำลังโหลดสรุปผลการสอบ…</div></div>'+
    '<div class="section-head"><div><h3>ประวัติการสอบ</h3><p>แสดงเฉพาะประวัติของบัญชีที่เข้าสู่ระบบ</p></div></div>'+
    '<div id="history-panel" class="panel"><div class="empty">กำลังโหลดประวัติการสอบ…</div></div>'+
    '';}
  function memberRoleMarkup(){const profile=window.KP_AUTH?.profile;const role=profile?.role;if(role==='admin')return '<span id="member-role-badge" class="badge">Admin</span>';if(window.KP_AUTH?.authenticated&&role==='user')return '<span id="member-role-badge" class="badge gray">User</span>';return '<span id="member-role-badge" class="badge gray">Guest</span>';}
  function member(){return intro('สมาชิกและแพ็กเกจ','จัดการบัญชี ตรวจสอบสิทธิ์ และดูแพ็กเกจการใช้งาน')+`
    <section class="panel"><div class="panel-head"><div><h3>ข้อมูลบัญชี</h3><p>สถานะการเข้าสู่ระบบปัจจุบัน</p></div>${memberRoleMarkup()}</div><div class="alert">เข้าสู่ระบบด้วย Google ได้จากปุ่มด้านบนของหน้าเว็บ เมื่อเข้าสู่ระบบสำเร็จ ชื่อและบทบาทของบัญชีจะแสดงบริเวณมุมขวาบน</div></section>
    <div class="section-head"><div><h3>แพ็กเกจสมาชิก</h3><p>โครงสร้างสิทธิ์การใช้งานเบื้องต้น</p></div></div>
    <div class="plan-grid"><article class="plan"><span class="badge gray">เริ่มต้น</span><h3>Free</h3><div class="plan-price">ฟรี</div><p>เริ่มต้นฝึกและทำความคุ้นเคยกับระบบ</p><ul><li>ฝึกข้อสอบตามโควตาที่กำหนด</li><li>ดูผลการฝึกเบื้องต้น</li></ul><button class="btn outline" disabled>แพ็กเกจปัจจุบัน (ตัวอย่าง)</button></article>
    <article class="plan"><span class="badge">สำหรับผู้เตรียมสอบ</span><h3>Premium</h3><div class="plan-price">—</div><p>เพิ่มขีดความสามารถในการฝึกและวิเคราะห์ผล</p><ul><li>สิทธิ์ฝึกข้อสอบตามแพ็กเกจ</li><li>Workshop และรายงานผลการฝึก</li></ul><button class="btn soft" disabled>ยังไม่เปิดจำหน่าย</button></article>
    <article class="plan"><span class="badge gray">สำหรับองค์กร</span><h3>Enterprise</h3><div class="plan-price">ติดต่อ</div><p>เครื่องมือสำหรับการจัดการผู้เรียนเป็นกลุ่ม</p><ul><li>จัดการสมาชิกและสิทธิ์</li><li>รายงานภาพรวมองค์กร</li></ul><button class="btn outline" disabled>ยังไม่เปิดให้บริการ</button></article></div>`;}
  const views={dashboard,mock,category,simulation,workshop,results,member};
  function closeMenu(){sidebar.classList.remove('open');scrim.classList.remove('show');}
  async function show(key){
    if(!views[key])key='dashboard';
    const requestId=++viewRequestId;
    root.innerHTML=views[key]();
    document.getElementById('page-title').textContent=titles[key];
    document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===key));
    closeMenu();
    try{
      if(key==='mock')examSets=await fetchExamSets();
      else if(key==='workshop'||key==='category')catalog=await fetchCatalog();
      else if(key==='simulation'){
        aiAvailability=await window.KP_AI_SIMULATION.getAvailability();
        aiActiveAttempt=null;
        if(window.KP_AUTH?.authenticated){try{aiActiveAttempt=await window.KP_AI_SIMULATION.getActiveAttempt();}catch(error){if(error.code!=='ACTIVE_SIMULATION_NOT_FOUND')throw error;}}
      }
      if(requestId===viewRequestId)root.innerHTML=views[key]();
    }catch(err){
      if(requestId===viewRequestId){
        root.innerHTML+=`<div class="alert error">โหลดข้อมูลไม่สำเร็จ: ${esc(err.message)}</div>`;
        notify('โหลดข้อมูลไม่สำเร็จ: '+err.message);
      }
    }
    if(key==='results')loadResults(1).catch(err=>{const panel=document.getElementById('history-panel');if(panel)panel.textContent='โหลดประวัติไม่สำเร็จ: '+err.message;});
  }
  document.getElementById('main-nav').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)show(b.dataset.view);});
  window.addEventListener('kp-auth-state',event=>{
    const badge=document.getElementById('member-role-badge');
    const profile=event.detail?.profile;
    const role=profile?.role;
    const adminNav=document.getElementById('admin-ai-nav');
    if(adminNav)adminNav.style.display=event.detail?.authenticated&&role==='admin'?'flex':'none';
    const blueprintNav=document.getElementById('admin-blueprint-nav');
    if(blueprintNav)blueprintNav.style.display=event.detail?.authenticated&&role==='admin'?'flex':'none';
    if(!badge)return;
    if(!event.detail?.authenticated){badge.textContent='Guest';badge.className='badge gray';return;}
    badge.textContent=role==='admin'?'Admin':'User';badge.className=role==='admin'?'badge':'badge gray';
  });

  let activeAttempt=null;
  let attemptAnswers={};
  let currentQuestionIndex=0;
  let submitting=false;
  let autosaveTimer=null;
  let autosaveState='saved';
  let autosaveSequence=0;
  let autosaveInFlight=false;
  let autosaveQueued=false;
  let countdownTimer=null;

  function renderAttempt(){
    if(!activeAttempt)return;
    const q=activeAttempt.questions[currentQuestionIndex];
    const previousQuestion=currentQuestionIndex>0?activeAttempt.questions[currentQuestionIndex-1]:null;
    const isBlueprintAttempt=activeAttempt.mode==='full_simulation';
    const sectionChanged=isBlueprintAttempt&&q.blueprintSectionTitle&&(!previousQuestion||previousQuestion.blueprintSectionTitle!==q.blueprintSectionTitle);
    const topicChanged=isBlueprintAttempt&&q.blueprintTopicTitle&&(!previousQuestion||previousQuestion.blueprintTopicTitle!==q.blueprintTopicTitle);
    const sectionNumber=sectionChanged?currentQuestionIndex+1:null;
    const selected=attemptAnswers[String(q.id)];
    const isPaused=activeAttempt.status==='paused';
    const remaining=isPaused?Number(activeAttempt.remainingSeconds||0):activeAttempt.deadlineAt?Math.max(0,Math.ceil((Date.parse(activeAttempt.deadlineAt)-Date.now())/1000)):null;
    const clock=remaining===null?'ไม่จำกัดเวลา':(isPaused?'พักสอบ • ':'')+String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
    const modeLabel=activeAttempt.mode==='ai_full_simulation'?'จำลองสนามจริง AI 100 ข้อ':activeAttempt.mode==='full_simulation'?'จำลองสนามจริง • Blueprint 100 ข้อ':activeAttempt.mode==='simulation'?'Set Exam • ข้อสอบย้อนหลัง':'กำลังทำข้อสอบ';
    const saveLabel=autosaveState==='saving'?'กำลังบันทึก…':autosaveState==='pending'?'รอบันทึก…':autosaveState==='error'?'บันทึกไม่สำเร็จ':'บันทึกแล้ว';
    root.innerHTML=`<div class="exam-toolbar"><button class="btn soft small" id="exit-attempt">ออกจากข้อสอบ</button><span class="badge">${modeLabel}</span>${(activeAttempt.mode==='full_simulation'||activeAttempt.mode==='ai_full_simulation')?'<button class="btn soft small" id="toggle-pause-attempt">'+(isPaused?'ทำข้อสอบต่อ':'พักสอบ')+'</button>':''}<span class="exam-progress">ข้อ ${currentQuestionIndex+1} / ${activeAttempt.questions.length}</span><strong id="exam-clock" class="badge">${clock}</strong></div>
      <div class="exam-progress-track"><span style="width:${((currentQuestionIndex+1)/activeAttempt.questions.length)*100}%"></span></div>
      ${sectionChanged?`<div class="exam-section-divider"><span>ส่วนที่ ${activeAttempt.questions[currentQuestionIndex].blueprintSectionCode==='part-1'?'1':activeAttempt.questions[currentQuestionIndex].blueprintSectionCode==='part-2'?'2':'3'}</span><strong>${esc(q.blueprintSectionTitle)}</strong><small>เริ่มข้อที่ ${sectionNumber}</small></div>`:''}
      ${topicChanged?`<div class="exam-topic-heading"><span>หัวข้อย่อย</span><strong>${esc(q.blueprintTopicTitle)}</strong></div>`:''}
      <section class="panel exam-panel"><div class="exam-question-meta"><span>${q.blueprintTopicTitle?esc(q.blueprintTopicTitle):q.subjectGroup?esc(q.subjectGroup):q.subject?esc(q.subject):'ข้อสอบ ก.พ.'}</span><span>ข้อที่ ${currentQuestionIndex+1}</span></div>
      ${q.passageTitle?`<h3 class="exam-passage-title">${esc(q.passageTitle)}</h3>`:''}
      ${q.groupInstruction?`<p class="exam-group-instruction">${esc(q.groupInstruction)}</p>`:''}
      ${q.passage?`<div class="exam-passage">${esc(q.passage)}</div>`:''}
      <h2 class="exam-question">${esc(q.questionText)}</h2>
      <div class="exam-choices">${q.choices.map((choice,i)=>`<label class="exam-choice ${selected===i?'selected':''}"><input type="radio" name="exam-answer" value="${i}" ${selected===i?'checked':''} ${isPaused?'disabled':''}><span class="choice-key">${String.fromCharCode(65+i)}</span><span>${esc(choice)}</span></label>`).join('')}</div>
      <div class="exam-actions"><button class="btn soft" id="prev-question" ${currentQuestionIndex===0?'disabled':''}>ข้อก่อนหน้า</button><span class="hint">ตอบแล้ว ${Object.keys(attemptAnswers).length} / ${activeAttempt.questions.length} ข้อ</span>${currentQuestionIndex<activeAttempt.questions.length-1?'<button class="btn" id="next-question">ข้อต่อไป</button>':'<button class="btn" id="review-submit"'+(isPaused?' disabled':'')+'>ตรวจทานและส่งข้อสอบ</button>'}</div></section>
      <div class="exam-number-grid">${activeAttempt.questions.map((item,i)=>`<button class="question-number ${i===currentQuestionIndex?'current':''} ${attemptAnswers[String(item.id)]!==undefined?'answered':''}" data-question-index="${i}" aria-label="ไปข้อที่ ${i+1}">${i+1}</button>`).join('')}</div>
      <p class="hint">สถานะคำตอบ: <strong id="autosave-status">${saveLabel}</strong> • ระบบบันทึกคำตอบไปยัง Server อัตโนมัติ</p>`;
  }
  function currentAnswers(){
    return activeAttempt.questions.filter(q=>attemptAnswers[String(q.id)]!==undefined)
      .map(q=>({questionId:q.id,selectedIndex:attemptAnswers[String(q.id)]}));
  }
  function queueAutosave(){
    if(!activeAttempt||activeAttempt.status==='paused')return;
    clearTimeout(autosaveTimer);
    autosaveState='pending';
    renderAttempt();
    const sequence=++autosaveSequence;
    autosaveTimer=setTimeout(async()=>{
      if(!activeAttempt)return;
      if(autosaveInFlight){autosaveQueued=true;return;}
      autosaveInFlight=true;
      autosaveState='saving';renderAttempt();
      try{
        await (activeAttempt.mode==='ai_full_simulation'?window.KP_AI_SIMULATION.saveAnswers(activeAttempt.id,currentAnswers()):window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers()));
        if(sequence===autosaveSequence){autosaveState='saved';renderAttempt();}
      }catch(error){
        if(sequence===autosaveSequence){
          if(String(error.message||'').includes('หมดเวลา')){submitAttempt(true);return;}
          autosaveState='error';renderAttempt();notify(error.message||'บันทึกคำตอบไม่สำเร็จ');
        }
      }finally{
        autosaveInFlight=false;
        if(autosaveQueued&&activeAttempt){autosaveQueued=false;queueAutosave();}
      }
    },450);
  }
  function startCountdown(){
    clearInterval(countdownTimer);
    if(!activeAttempt?.deadlineAt||activeAttempt.status==='paused')return;
    countdownTimer=setInterval(()=>{
      if(!activeAttempt)return clearInterval(countdownTimer);
      const remaining=Math.max(0,Math.ceil((Date.parse(activeAttempt.deadlineAt)-Date.now())/1000));
      const clock=document.getElementById('exam-clock');
      if(clock)clock.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
      if(remaining<=300&&remaining>0&&!activeAttempt.warningShown){activeAttempt.warningShown=true;notify('เหลือเวลาอีก 5 นาที กรุณาตรวจทานคำตอบ');}
      if(remaining<=0){clearInterval(countdownTimer);submitAttempt(true);}
    },1000);
  }
  async function loadResults(page=1){
    const panel=document.getElementById('history-panel');
    const summary=document.getElementById('results-summary');
    if(!panel||!summary)return;
    if(!window.KP_AUTH?.authenticated){
      panel.innerHTML='<div class="empty"><strong>กรุณาเข้าสู่ระบบ</strong>ประวัติการสอบจะแสดงเฉพาะบัญชีที่เข้าสู่ระบบ</div>';
      const aiPanel=document.getElementById('ai-history-panel');
      if(aiPanel)aiPanel.innerHTML='<div class="empty">กรุณาเข้าสู่ระบบเพื่อดูประวัติจำลองสนามจริง AI</div>';
      return;
    }
    panel.innerHTML='<div class="empty">กำลังโหลดประวัติการสอบ…</div>';
    const data=await window.KP_EXAM_ENGINE.getHistory({page,limit:20});
    const stats=data.summary||{};
    summary.innerHTML=[
      ['คะแนนเฉลี่ย',stats.average_percentage==null?'—':Number(stats.average_percentage).toFixed(1)+'%'],
      ['คะแนนสูงสุด',stats.best_percentage==null?'—':Number(stats.best_percentage).toFixed(1)+'%'],
      ['จำนวนครั้งที่สอบ',stats.total_attempts||0],
      ['สอบเสร็จแล้ว',stats.completed_count||0]
    ].map(([label,value])=>'<article class="stat"><div class="stat-top">'+label+'</div><div class="stat-value">'+esc(value)+'</div></article>').join('');
    const rows=(data.attempts||[]).map(item=>{
      const status=item.status==='submitted'?'ส่งแล้ว':item.status==='expired'?'หมดเวลา':item.status==='paused'?'พักสอบ':'กำลังทำ';
      const mode=item.mode==='full_simulation'?'จำลองสนามจริง 100 ข้อ':item.mode==='simulation'?'Mock Exam':'ฝึกทั่วไป';
      const score=item.score==null?'—':item.score+' / '+item.question_count;
      const percent=item.percentage==null?'—':Number(item.percentage).toFixed(1)+'%';
      const action=item.status==='in_progress'||item.status==='paused'?'<button class="btn soft small" data-resume-attempt="'+esc(item.id)+'">ทำต่อ</button>':'—';
      return '<tr><td>'+esc(item.exam_year_label||('ปีสอบ #'+item.exam_year_id))+'</td><td>'+esc(mode)+'</td><td>'+esc(score)+'</td><td>'+esc(percent)+'</td><td>'+esc(status)+'</td><td>'+esc(item.started_at||'')+'</td><td>'+action+'</td></tr>';
    }).join('');
    panel.innerHTML=rows?'<div class="table-wrap"><table><thead><tr><th>ปีสอบ</th><th>รูปแบบ</th><th>คะแนน</th><th>เปอร์เซ็นต์</th><th>สถานะ</th><th>เริ่มสอบ</th><th>การทำรายการ</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="form-actions"><button class="btn soft small" data-history-page="'+(page-1)+'" '+(page<=1?'disabled':'')+'>ก่อนหน้า</button><span class="hint">หน้า '+page+' / '+(data.pagination?.total_pages||1)+'</span><button class="btn soft small" data-history-page="'+(page+1)+'" '+(page>=(data.pagination?.total_pages||1)?'disabled':'')+'>ถัดไป</button></div>':'<div class="empty"><strong>ไม่พบประวัติการสอบ</strong>เริ่มฝึกข้อสอบเพื่อสร้างประวัติของคุณ</div>';
    const aiPanel=document.getElementById('ai-history-panel');
    if(aiPanel){
      const aiData=await window.KP_AI_SIMULATION.getHistory({page,limit:20});
      const aiRows=(aiData.attempts||[]).map(item=>{
        const status=item.status==='submitted'?'ส่งแล้ว':item.status==='expired'?'หมดเวลา':item.status==='paused'?'พักสอบ':'กำลังทำ';
        const score=item.score==null?'—':item.score+' / 100';
        const percent=item.percentage==null?'—':Number(item.percentage).toFixed(1)+'%';
        const action=item.status==='in_progress'||item.status==='paused'?'<button class="btn soft small" data-resume-ai="'+esc(item.id)+'">ทำต่อ</button>':'—';
        return '<tr><td>AI • 100 ข้อ</td><td>'+esc(score)+'</td><td>'+esc(percent)+'</td><td>'+esc(status)+'</td><td>'+esc(item.started_at||'')+'</td><td>'+action+'</td></tr>';
      }).join('');
      aiPanel.innerHTML=aiRows?'<div class="table-wrap"><table><thead><tr><th>รูปแบบ</th><th>คะแนน</th><th>เปอร์เซ็นต์</th><th>สถานะ</th><th>เริ่มสอบ</th><th>การทำรายการ</th></tr></thead><tbody>'+aiRows+'</tbody></table></div>':'<div class="empty"><strong>ยังไม่มีประวัติสนามจำลอง AI</strong>ผลการสอบ AI จะถูกบันทึกแยกจากคลังฝึกทั่วไป</div>';
    }

  }
  async function resumeSavedAttempt(attemptId){
    try{
      activeAttempt=await window.KP_EXAM_ENGINE.resumeAttempt(attemptId);
      attemptAnswers={};
      activeAttempt.questions.forEach(q=>{if(q.selectedIndex!==null)attemptAnswers[String(q.id)]=q.selectedIndex;});
      const firstUnanswered=activeAttempt.questions.findIndex(q=>q.selectedIndex===null);
      currentQuestionIndex=firstUnanswered>=0?firstUnanswered:0;
      autosaveState="saved";
      renderAttempt();
      if(activeAttempt.status!=="paused")startCountdown();
    }catch(error){notify(error.message||"ไม่สามารถกลับมาทำข้อสอบต่อได้");show("results");}
  }

  async function resumeAiAttempt(attemptId){
    try{
      activeAttempt=await window.KP_AI_SIMULATION.resumeAttempt(attemptId);
      attemptAnswers={};
      activeAttempt.questions.forEach(q=>{if(q.selectedIndex!==null)attemptAnswers[String(q.id)]=q.selectedIndex;});
      const firstUnanswered=activeAttempt.questions.findIndex(q=>q.selectedIndex===null);
      currentQuestionIndex=firstUnanswered>=0?firstUnanswered:0;
      autosaveState="saved";
      renderAttempt();
      if(activeAttempt.status!=="paused")startCountdown();
    }catch(error){notify(error.message||"ไม่สามารถกลับมาทำสนามจำลองต่อได้");show("simulation");}
  }

  async function beginAttempt(mode="practice",options={}){
    const simulation=mode==="simulation";
    const fullSimulation=mode==="full_simulation";
    const year=fullSimulation?null:(options.examYearId??document.getElementById(simulation?"mock-year":"exam-year")?.value);
    const count=Number(options.questionCount??(fullSimulation?100:document.getElementById(simulation?"mock-count":"question-count")?.value??(simulation?50:10)));
    if(!fullSimulation&&!year&&!options.examSetId){notify("ไม่พบปีข้อสอบของชุดที่เลือก");return;}
    const button=options.button||document.getElementById(fullSimulation?"start-full-simulation":simulation?"start-mock":"start-practice");
    const originalLabel=button?.textContent;
    if(button){button.disabled=true;button.textContent="กำลังเตรียมข้อสอบ…";}
    try{
      activeAttempt=await window.KP_EXAM_ENGINE.startAttempt({
        examYearId:year,examSetId:options.examSetId??null,subcategoryId:options.subcategoryId??null,
        difficulty:options.difficulty??null,questionCount:count,mode
      });
      attemptAnswers={};currentQuestionIndex=0;autosaveState="saved";renderAttempt();startCountdown();
    }catch(error){
      notify(error.message||"ไม่สามารถเริ่มข้อสอบได้");
      if(button){button.disabled=false;button.textContent=originalLabel||"ลองเริ่มอีกครั้ง";}
    }
  }
  async function submitAttempt(automatic=false){
    if(!activeAttempt||submitting)return;
    const unanswered=activeAttempt.questions.length-Object.keys(attemptAnswers).length;
    if(!automatic&&unanswered>0&&!window.confirm("ยังไม่ได้ตอบ "+unanswered+" ข้อ ต้องการส่งข้อสอบหรือไม่?"))return;
    submitting=true;
    clearTimeout(autosaveTimer);clearInterval(countdownTimer);autosaveQueued=false;autosaveSequence++;
    const button=document.getElementById("review-submit");
    if(button){button.disabled=true;button.textContent="กำลังส่งข้อสอบ…";}
    try{
      while(autosaveInFlight)await new Promise(resolve=>setTimeout(resolve,25));
      const result=await window.KP_EXAM_ENGINE.submitAttempt(activeAttempt.id,currentAnswers());
      const data=result.result||result;
      const score=Number(data.score??data.correct_count);
      const total=Number(data.total??activeAttempt.questions.length);
      const percentage=Number(data.percentage??(total?score/total*100:0));
      const expired=data.status==="expired";
      root.innerHTML=`<div class="page-intro"><div><h2>${expired?"หมดเวลาสอบ":"ผลการสอบ"}</h2><p>${expired?"ระบบปิดรับคำตอบและบันทึกคะแนนจากคำตอบที่บันทึกไว้":"ระบบตรวจคะแนนจาก Server แล้ว"}</p></div></div>
        <section class="panel result-summary"><div class="result-score">${Number.isFinite(score)?score:"—"} <small>/ ${Number.isFinite(total)?total:activeAttempt.questions.length}</small></div>
        <h3>คะแนนที่ได้</h3><div class="result-percent">${Number.isFinite(percentage)?percentage.toFixed(1):"—"}%</div>
        <p class="muted">Attempt ID: ${esc(activeAttempt.id)}</p>${Array.isArray(data.sections)&&data.sections.length?`<div class="section-results"><h3>คะแนนแยกตามส่วน</h3>${data.sections.map(section=>`<article class="topic"><strong>${esc(section.title)}</strong><p>${section.score}/${section.total} คะแนน • เกณฑ์ ${section.required_score} คะแนน</p><span>${section.passed?"ผ่าน":"ไม่ผ่าน"}</span></article>`).join("")}<h3>${data.is_passed?"ผ่านเกณฑ์ทุกส่วน":"ไม่ผ่านเกณฑ์อย่างน้อยหนึ่งส่วน"}</h3></div>`:""}<button class="btn" id="return-history">ดูประวัติการสอบ</button></section>`;
      activeAttempt=null;attemptAnswers={};notify(expired?"บันทึกผลเมื่อหมดเวลาแล้ว":"บันทึกผลการสอบแล้ว");
    }catch(error){
      notify(error.message||"ส่งข้อสอบไม่สำเร็จ กรุณาลองอีกครั้ง");
      if(button){button.disabled=false;button.textContent="ตรวจทานและส่งข้อสอบ";}
      if(activeAttempt?.deadlineAt&&Date.parse(activeAttempt.deadlineAt)<=Date.now())setTimeout(()=>submitAttempt(true),1000);
    }finally{submitting=false;}
  }
  root.addEventListener('change',e=>{
    if(e.target.id==='category-subject'){
      const option=e.target.selectedOptions?.[0],count=document.getElementById('category-available-count');
      if(count)count.textContent=(Number(option?.dataset.count||0))+' ข้อ';return;
    }
    if(e.target.id==='workshop-subject'){
      const option=e.target.selectedOptions?.[0];
      const count=document.getElementById('workshop-available-count');
      if(count)count.textContent=(Number(option?.dataset.count||0))+' ข้อ';
      return;
    }
    if(e.target.matches('input[name="exam-answer"]')&&activeAttempt){
      const q=activeAttempt.questions[currentQuestionIndex];
      attemptAnswers[String(q.id)]=Number(e.target.value);
      queueAutosave();
    }
  });
  root.addEventListener('click',async e=>{
    const go=e.target.closest('[data-go]');
    if(go){show(go.dataset.go);return;}
    const setButton=e.target.closest('[data-start-set]');
    if(setButton){beginAttempt('simulation',{examSetId:Number(setButton.dataset.startSet),examYearId:Number(setButton.dataset.setYear),questionCount:Number(setButton.dataset.setCount),button:setButton});return;}
    if(e.target.id==='start-category'){
      const option=document.getElementById('category-subject')?.selectedOptions?.[0];
      if(!option?.value||!option.dataset.year){notify('กรุณาเลือกหมวดวิชาที่มีข้อสอบ');return;}
      beginAttempt('practice',{subcategoryId:option.value,examYearId:Number(option.dataset.year),questionCount:Number(document.getElementById('category-count')?.value||10),button:e.target});return;
    }
    if(e.target.id==='start-full-simulation'){beginAttempt('full_simulation',{questionCount:100,button:e.target});return;}
    if(e.target.id==='start-workshop'){
      const subject=document.getElementById('workshop-subject');
      const option=subject?.selectedOptions?.[0];
      if(!option?.value||!option.dataset.year){notify('กรุณาเลือกหมวดวิชาที่มีข้อสอบ');return;}
      beginAttempt('practice',{subcategoryId:option.value,examYearId:Number(option.dataset.year),questionCount:Number(document.getElementById('workshop-count')?.value||10),difficulty:document.getElementById('workshop-difficulty')?.value||null,button:e.target});return;
    }
    if(e.target.id==='toggle-pause-attempt'&&activeAttempt){
      const button=e.target;
      button.disabled=true;
      try{
        clearTimeout(autosaveTimer);autosaveQueued=false;autosaveSequence++;
        while(autosaveInFlight)await new Promise(resolve=>setTimeout(resolve,25));
        clearTimeout(autosaveTimer);autosaveQueued=false;
        if(activeAttempt.status==='paused'){
          activeAttempt=await (activeAttempt.mode==='ai_full_simulation'?window.KP_AI_SIMULATION.continueAttempt(activeAttempt.id):window.KP_EXAM_ENGINE.continueAttempt(activeAttempt.id));
          attemptAnswers={};
          activeAttempt.questions.forEach(q=>{if(q.selectedIndex!==null)attemptAnswers[String(q.id)]=q.selectedIndex;});
          notify('กลับเข้าสู่สนามสอบแล้ว');
          renderAttempt();startCountdown();
        }else{
          await (activeAttempt.mode==='ai_full_simulation'?window.KP_AI_SIMULATION.saveAnswers(activeAttempt.id,currentAnswers()):window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers()));
          const paused=await (activeAttempt.mode==='ai_full_simulation'?window.KP_AI_SIMULATION.pauseAttempt(activeAttempt.id):window.KP_EXAM_ENGINE.pauseAttempt(activeAttempt.id));
          activeAttempt.status='paused';
          activeAttempt.remainingSeconds=paused.remaining_seconds;
          activeAttempt.deadlineAt=null;
          notify('พักสนามสอบแล้ว เวลาที่เหลือถูกบันทึกไว้');
          clearInterval(countdownTimer);renderAttempt();
        }
      }catch(error){notify(error.message||'ไม่สามารถเปลี่ยนสถานะสนามสอบได้');renderAttempt();}
      return;
    }
    const resumeAiButton=e.target.closest('[data-resume-ai]');
    if(resumeAiButton){resumeAiAttempt(resumeAiButton.dataset.resumeAi);return;}
    const resumeButton=e.target.closest('[data-resume-attempt]');
    if(resumeButton){resumeSavedAttempt(resumeButton.dataset.resumeAttempt);return;}
    const historyPage=e.target.closest('[data-history-page]');
    if(historyPage&&!historyPage.disabled){loadResults(Number(historyPage.dataset.historyPage)).catch(err=>notify(err.message));return;}
    if(e.target.id==='prev-question'&&currentQuestionIndex>0){currentQuestionIndex--;renderAttempt();return;}
    if(e.target.id==='next-question'&&currentQuestionIndex<activeAttempt.questions.length-1){currentQuestionIndex++;renderAttempt();return;}
    if(e.target.id==='review-submit'){submitAttempt();return;}
    if(e.target.id==='exit-attempt'){
      if(window.confirm('ออกจากข้อสอบหรือไม่? ระบบจะบันทึกคำตอบล่าสุดก่อนออก และสามารถกลับมาทำต่อจากประวัติการสอบได้')){
        clearTimeout(autosaveTimer);autosaveQueued=false;autosaveSequence++;
        try{
          while(autosaveInFlight)await new Promise(resolve=>setTimeout(resolve,25));
          if(activeAttempt.status!=='paused')await (activeAttempt.mode==='ai_full_simulation'?window.KP_AI_SIMULATION.saveAnswers(activeAttempt.id,currentAnswers()):window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers()));
          clearInterval(countdownTimer);activeAttempt=null;attemptAnswers={};show('results');
        }catch(error){
          if(String(error.message||'').includes('หมดเวลา')){await submitAttempt(true);}
          else notify('ยังออกจากข้อสอบไม่ได้ เพราะบันทึกคำตอบล่าสุดไม่สำเร็จ: '+(error.message||'ลองอีกครั้ง'));
        }
      }
      return;
    }
    if(e.target.id==='return-history'){show('results');return;}
    const jump=e.target.closest('[data-question-index]');
    if(jump&&activeAttempt){currentQuestionIndex=Number(jump.dataset.questionIndex);renderAttempt();}
  });
  document.getElementById('menu-toggle').addEventListener('click',()=>{sidebar.classList.toggle('open');scrim.classList.toggle('show');});
  scrim.addEventListener('click',closeMenu);
  document.getElementById('help-button').addEventListener('click',()=>notify('ศูนย์ช่วยเหลือ KP e-Exam อยู่ระหว่างจัดทำ'));
  document.getElementById('year-now').textContent=new Date().getFullYear();
  if(cfg.apiBaseUrl)document.getElementById('environment-label').textContent='เชื่อมต่อ API Exam Engine';
  show('dashboard');
})();