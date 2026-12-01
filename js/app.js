(() => {
  const cfg=window.KP_CONFIG||{};
  const root=document.getElementById('view-container');
  const sidebar=document.getElementById('sidebar');
  const scrim=document.getElementById('scrim');
  const titles={dashboard:'ภาพรวม','by-year':'ฝึกสอบตามรายวิชา',mock:'คลังข้อสอบ',bank:'จำลองสนามจริง',results:'ผลการสอบ',member:'สมาชิก',admin:'จัดการระบบ'};
  let years=[];
  let catalog={subject_groups:[],subcategories:[]};
  let examSets=[];
  let viewRequestId=0;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function notify(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.classList.remove('show'),2600);}
  const intro=(title,desc)=>`<div class="page-intro"><div><h2>${title}</h2><p>${desc}</p></div></div>`;
  const panelHead=(title,desc)=>`<div class="panel-head"><div><h3>${title}</h3><p>${desc||''}</p></div></div>`;
  function dashboard(){return `
    <section class="welcome"><div class="welcome-inner"><div class="overline">YOUR NEXT STEP STARTS HERE</div><h2>เตรียมสอบ ก.พ. อย่างเป็นระบบ</h2><p>ฝึกฝนอย่างมีเป้าหมาย ติดตามพัฒนาการ และพร้อมสำหรับทุกสนามสอบ</p><div class="welcome-actions"><button class="btn light" data-go="by-year">ฝึกสอบตามรายวิชา</button><button class="btn ghost" data-go="mock">เปิดคลังข้อสอบ</button></div></div></section>
    <div class="stats">
      <article class="stat"><div class="stat-top">คะแนนเฉลี่ย <span class="stat-icon">◉</span></div><div class="stat-value" id="stat-avg">—</div><div class="stat-foot" id="stat-avg-foot">รอข้อมูลผลการสอบ</div></article>
      <article class="stat"><div class="stat-top">ชุดข้อสอบที่ทำแล้ว <span class="stat-icon">▤</span></div><div class="stat-value" id="stat-attempts">0</div><div class="stat-foot" id="stat-attempts-foot">เริ่มฝึกเพื่อบันทึกสถิติ</div></article>
      <article class="stat"><div class="stat-top">เวลาฝึกทั้งหมด <span class="stat-icon">◷</span></div><div class="stat-value" id="stat-hours">0 นาที</div><div class="stat-foot" id="stat-hours-foot">เวลาฝึกสะสม</div></article>
      <article class="stat"><div class="stat-top">ความคืบหน้า <span class="stat-icon">↗</span></div><div class="stat-value" id="stat-progress">0%</div><div class="stat-foot" id="stat-progress-foot">เป้าหมายการเตรียมสอบ</div></article>
    </div>
    <div class="section-head"><div><h3>เลือกวิธีฝึกของคุณ</h3><p>เริ่มจากรูปแบบที่เหมาะกับเป้าหมาย</p></div></div>
    <div class="quick-grid">
      <article class="feature"><div class="feature-icon">▣</div><h3>ฝึกสอบตามรายวิชา</h3><p>เลือกจากรายวิชาที่มีในฐานข้อมูล พร้อมดูจำนวนข้อสอบก่อนเริ่มฝึก</p><button class="btn" data-go="by-year">เลือกรายวิชา</button></article>
      <article class="feature"><div class="feature-icon">◷</div><h3>คลังข้อสอบ</h3><p>เลือกชุดข้อสอบตามรอบสอบ วันที่ และจำนวนข้อจากฐานข้อมูล</p><button class="btn soft" data-go="mock">เลือกชุดข้อสอบ</button></article>
      <article class="feature"><div class="feature-icon">▤</div><h3>จำลองสนามจริง</h3><p>ฝึกทำข้อสอบแบบจับเวลา พร้อมบันทึกคำตอบและรายงานผล</p><button class="btn soft" data-go="bank">ดูรูปแบบการสอบ</button></article>
    </div>
    <div class="dashboard-grid">
      <section><div class="section-head"><div><h3>กิจกรรมล่าสุด</h3><p>ประวัติการฝึกและผลสอบของคุณ</p></div><button class="text-link" data-go="results">ดูผลการสอบ</button></div><div class="panel" id="dashboard-recent"><div class="empty"><strong>ยังไม่มีกิจกรรม</strong>เมื่อเริ่มทำข้อสอบ ประวัติและคะแนนจะปรากฏที่นี่</div></div></section>
      <section><div class="section-head"><div><h3>เป้าหมายการเตรียมสอบ</h3><p>ติดตามแผนการฝึกของคุณ</p></div></div><div class="panel"><div class="score-placeholder"><div class="score-ring" id="goal-ring">0%</div><p class="muted" style="font-size:10px">ยังไม่ได้ตั้งเป้าหมาย</p><button class="btn soft small" data-go="member">ดูบัญชีสมาชิก</button></div></div></section>
    </div>`;}
  async function fetchYears(){
    const base=String(cfg.apiBaseUrl||'').replace(/\/$/,'');
    if(!base)return [];
    const response=await fetch(base+'/api/exam-years',{headers:{Accept:'application/json'},credentials:'include'});
    if(!response.ok)throw new Error('API '+response.status);
    const body=await response.json();
    const list=Array.isArray(body)?body:(body.data?.exam_years||body.data?.years||body.exam_years||body.examYears||body.years||[]);
    return list.filter(x=>x&&x.is_active!==0&&x.is_active!==false).map(x=>({id:x.id,label:x.label||String(x.year_be??x.year??''),year:x.year_be??x.year,questionCount:Number(x.question_count||0)})).filter(x=>x.id!==undefined&&x.label);
  }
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
  function formatHours(seconds){const h=Math.floor(seconds/3600),m=Math.floor((seconds%3600)/60);return h>0?h+' ชม.'+(m?' '+m+' นาที':''):(m+' นาที');}
  const isAdmin=()=>window.KP_AUTH?.authenticated&&window.KP_AUTH?.profile?.role==='admin';
  async function loadDashboard(){
    const set=(id,text,foot)=>{const el=document.getElementById(id);if(el)el.textContent=text;if(foot){const footEl=document.getElementById(id+'-foot');if(footEl)footEl.textContent=foot;}};
    if(!window.KP_AUTH?.authenticated){set('stat-attempts','0','เข้าสู่ระบบเพื่อบันทึกสถิติ');return;}
    const stats=await window.KP_ACCOUNT_API.getStats();
    const s=stats.summary||{};
    set('stat-avg',s.average_percentage==null?'—':Number(s.average_percentage).toFixed(1)+'%','จากชุดที่สอบเสร็จ '+(s.completed_count||0)+' ชุด');
    set('stat-attempts',String(s.total_attempts||0),'สอบเสร็จแล้ว '+(s.completed_count||0)+' ชุด');
    set('stat-hours',formatHours(Number(s.practice_seconds||0)),'เวลาฝึกสะสม (จาก Server)');
    const goalTarget=20;
    const progress=s.completed_count?Math.min(100,Math.round(s.completed_count/goalTarget*100)):0;
    set('stat-progress',progress+'%','เป้าหมาย '+goalTarget+' ชุดแรกของคุณ');
    const ring=document.getElementById('goal-ring');if(ring)ring.textContent=progress+'%';
    const recent=document.getElementById('dashboard-recent');
    if(recent){
      const history=await window.KP_EXAM_ENGINE.getHistory({page:1,limit:4});
      const rows=(history.attempts||[]).map(item=>{
        const status=item.status==='submitted'?'ส่งแล้ว':item.status==='expired'?'หมดเวลา':item.status==='paused'?'พักสอบ':'กำลังทำ';
        const percent=item.percentage==null?'—':Number(item.percentage).toFixed(1)+'%';
        return '<tr><td>'+esc(item.exam_year_label||('ปีสอบ #'+item.exam_year_id))+'</td><td>'+esc(percent)+'</td><td>'+esc(status)+'</td><td>'+esc(item.started_at||'')+'</td></tr>';
      }).join('');
      recent.innerHTML=rows?'<div class="table-wrap"><table><thead><tr><th>รายวิชา/ปีสอบ</th><th>คะแนน</th><th>สถานะ</th><th>เริ่มสอบ</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty"><strong>ยังไม่มีกิจกรรม</strong>เมื่อเริ่มทำข้อสอบ ประวัติและคะแนนจะปรากฏที่นี่</div>';
    }
  }
  async function loadAnalytics(){
    const panel=document.getElementById('results-analytics');
    if(!panel)return;
    if(!window.KP_AUTH?.authenticated){panel.innerHTML='<div class="alert info">เข้าสู่ระบบเพื่อดูวิเคราะห์ผลรายหมวดวิชา</div>';return;}
    const stats=await window.KP_ACCOUNT_API.getStats();
    const groups=stats.per_group||[];
    const trend=(stats.trend||[]).slice(-10);
    const bar=value=>'<span class="mini-bar"><span style="width:'+Math.max(0,Math.min(100,Number(value)||0))+'%"></span></span>';
    panel.innerHTML='<div class="section-head"><div><h3>วิเคราะห์ผลรายหมวดวิชา</h3><p>สัดส่วนข้อที่ตอบถูกจากชุดที่สอบเสร็จแล้วเท่านั้น</p></div></div>'+
      (groups.length?'<div class="table-wrap"><table><thead><tr><th>หมวดวิชา</th><th>ตอบแล้ว</th><th>ถูก</th><th>สัดส่วนถูก</th></tr></thead><tbody>'+groups.map(g=>'<tr><td>'+esc(g.group_name)+'</td><td>'+esc(g.answered_count)+'</td><td>'+esc(g.correct_count)+'</td><td>'+bar(g.percentage)+' <strong>'+(g.percentage==null?'—':Number(g.percentage).toFixed(1)+'%')+'</strong></td></tr>').join('')+'</tbody></table></div>':'<div class="panel empty">ยังไม่มีข้อมูลเชิงวิเคราะห์ เริ่มฝึกและส่งข้อสอบเพื่อดูรายงาน</div>')+
      (trend.length?'<div class="section-head"><div><h3>แนวโน้มคะแนนล่าสุด</h3><p>'+trend.length+' ชุดที่สอบเสร็จล่าสุด เรียงจากเก่าไปใหม่</p></div></div><div class="trend-row">'+trend.map(item=>'<div class="trend-cell"><div class="trend-value">'+(item.percentage==null?'—':Number(item.percentage).toFixed(0)+'%')+'</div>'+bar(item.percentage)+'</div>').join('')+'</div>':'');
  }
  let membership=null;
  let packages=[];
  let orderFlow=null;
  const ORDER_STATUS_TH={pending:'รอชำระเงิน',awaiting_verification:'รอตรวจสอบ',paid:'ชำระแล้ว',cancelled:'ยกเลิก',expired:'หมดเวลา',rejected:'ไม่ผ่านการตรวจ'};
  function planCard(pkg){
    const isCurrent=membership&&((pkg.id==='free'&&!membership.entitlement?.is_premium)||(membership.entitlement?.is_premium&&String(pkg.id||'').indexOf('premium')===0));
    const buy=pkg.purchasable?'<button class="btn" data-buy-package="'+esc(pkg.id)+'">สั่งซื้อแพ็กเกจนี้</button>':'<button class="btn outline" disabled>'+(pkg.id==='free'?'แพ็กเกจพื้นฐาน':'ติดต่อทีมงาน')+'</button>';
    return '<article class="plan'+(isCurrent?' current':'')+'">'+(isCurrent?'<span class="badge">แพ็กเกจของคุณ</span>':'<span class="badge gray">'+esc(pkg.tagline||'')+'</span>')+'<h3>'+esc(pkg.name)+'</h3><div class="plan-price">'+(pkg.purchasable?Number(pkg.price_thb).toLocaleString('th-TH')+' ฿':'ฟรี')+'</div><ul>'+(pkg.features||[]).map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>'+buy+(pkg.duration_days?'<small class="hint">ระยะเวลาสิทธิ์ '+esc(pkg.duration_days)+' วัน</small>':'')+'</article>';
  }
  function renderOrderFlow(){
    const panel=document.getElementById('member-order-flow');
    if(!panel)return;
    if(!orderFlow){panel.innerHTML='';return;}
    const inst=orderFlow.instructions||{};
    const order=orderFlow.order||{};
    panel.innerHTML='<section class="panel form-panel"><div class="panel-head"><div><h3>คำสั่งซื้อ <span class="mono">'+esc(String(order.id||'').slice(0,8))+'…</span></h3><p>'+esc(order.package_name||'')+' • '+esc(Number(order.amount_thb||0).toLocaleString('th-TH'))+' บาท • ช่องทาง '+(order.payment_method==='promptpay'?'PromptPay':'โอนธนาคาร')+'</p></div><span class="badge">'+esc(ORDER_STATUS_TH[order.status]||order.status||'')+'</span></div>'+
      '<div class="alert">'+esc(inst.note||'')+(inst.promptpay_id?'<br><strong>PromptPay:</strong> '+esc(inst.promptpay_id)+(inst.account_name?' • '+esc(inst.account_name):''):'')+(inst.account_number?'<br><strong>ธนาคาร:</strong> '+esc(inst.bank_name||'')+' '+esc(inst.account_number)+' '+esc(inst.account_name||''):'')+'</div>'+
      '<form id="payment-reference-form" class="stack-form"><label class="field"><span>เลขอ้างอิงธุรกรรม (จากสลิปโอนเงิน)</span><input id="payment-reference" required minlength="6" maxlength="64" pattern="[A-Za-z0-9][A-Za-z0-9._/-]{5,63}" placeholder="เช่น 250901143812345"></label><div class="form-actions"><button class="btn" type="submit">แจ้งชำระเงิน</button><button class="btn outline" type="button" id="cancel-order-flow">ยกเลิกคำสั่งซื้อ</button></div></form><p class="hint">เมื่อแจ้งชำระเงิน ทีมงานจะตรวจสอบและเปิดสิทธิ์ Premium ให้จากหน้าจัดการระบบ</p></section>';
  }
  function renderMember(){
    const plans=document.getElementById('member-plans');
    if(plans)plans.innerHTML=packages.length?packages.map(planCard).join(''):'<div class="panel empty">ยังไม่มีแพ็กเกจเปิดใช้งานในระบบ</div>';
    const badge=document.getElementById('member-plan-badge');
    if(badge){const ent=membership?.entitlement;badge.textContent=ent?.is_premium?'Premium ถึง '+String(ent.premium_until||'').replace('T',' ').slice(0,16):'Free';badge.className='badge'+(ent?.is_premium?'':' gray');}
    const ordersPanel=document.getElementById('member-orders');
    if(ordersPanel){
      const orders=membership?.recent_orders||[];
      ordersPanel.innerHTML=orders.length?'<div class="table-wrap"><table><thead><tr><th>คำสั่งซื้อ</th><th>แพ็กเกจ</th><th>จำนวนเงิน</th><th>สถานะ</th><th>สร้างเมื่อ</th><th>การทำรายการ</th></tr></thead><tbody>'+orders.map(o=>{
        const canCancel=o.status==='pending'||o.status==='awaiting_verification';
        return '<tr><td class="mono">'+esc(String(o.id||'').slice(0,8))+'…</td><td>'+esc(o.package_name||o.package_id)+'</td><td>'+esc(Number(o.amount_thb||0).toLocaleString('th-TH'))+' ฿</td><td>'+esc(ORDER_STATUS_TH[o.status]||o.status)+'</td><td>'+esc(o.created_at||'')+'</td><td>'+(canCancel?'<button class="btn soft small" data-cancel-order="'+esc(o.id)+'">ยกเลิก</button>':'—')+'</td></tr>';
      }).join('')+'</tbody></table></div>':'<div class="empty">ยังไม่มีคำสั่งซื้อ</div>';
    }
    renderOrderFlow();
  }
  async function loadMember(){
    if(!window.KP_AUTH?.authenticated)return;
    const [nextMembership,nextPackages]=await Promise.all([window.KP_ACCOUNT_API.getMembership(),window.KP_ACCOUNT_API.getPackages().catch(()=>({packages:[]}))]);
    membership=nextMembership;
    packages=nextPackages.packages||[];
    renderMember();
  }
  async function beginOrder(packageId,button){
    if(!window.KP_AUTH?.authenticated){notify('กรุณาเข้าสู่ระบบก่อนสั่งซื้อ');return;}
    const method=window.prompt('เลือกช่องทางชำระเงิน: พิมพ์ promptpay หรือ bank_transfer','promptpay');
    if(!method)return;
    const normalized=method.trim().toLowerCase();
    if(!['promptpay','bank_transfer'].includes(normalized)){notify('ช่องทางชำระเงินไม่ถูกต้อง');return;}
    if(button){button.disabled=true;button.textContent='กำลังสร้างคำสั่งซื้อ…';}
    try{
      orderFlow=await window.KP_ACCOUNT_API.createOrder(packageId,normalized);
      renderOrderFlow();
      document.getElementById('member-order-flow')?.scrollIntoView({behavior:'smooth',block:'center'});
    }catch(error){notify(error.message||'สร้างคำสั่งซื้อไม่สำเร็จ');}
    finally{if(button){button.disabled=false;button.textContent='สั่งซื้อแพ็กเกจนี้';}}
  }
  async function cancelOrderById(orderId){
    if(!orderId)return;
    if(!window.confirm('ยกเลิกคำสั่งซื้อนี้หรือไม่?'))return;
    try{orderFlow=null;await window.KP_ACCOUNT_API.cancelOrder(orderId);notify('ยกเลิกคำสั่งซื้อแล้ว');await loadMember();}
    catch(error){notify(error.message||'ยกเลิกคำสั่งซื้อไม่สำเร็จ');}
  }
  let adminTab='users';
  let adminCache={};
  let editingQuestionId=null;
  function admin(){
    if(!isAdmin())return intro('จัดการระบบ','ส่วนนี้ใช้ได้กับบัญชี Admin เท่านั้น ระบบตรวจสอบสิทธิ์ที่ API ทุกคำขอ')+'<div class="alert error">บัญชีของคุณไม่มีสิทธิ์ Admin</div>';
    const tabs=[['users','สมาชิก'],['questions','คลังข้อสอบ'],['payments','การชำระเงิน']];
    return intro('จัดการระบบ','จัดการบัญชีผู้ใช้ คลังข้อสอบ และยืนยันการชำระเงิน ทุกคำขอตรวจสิทธิ์ฝั่ง Server')+
      '<div class="tab-row">'+tabs.map(pair=>'<button class="btn small'+(adminTab===pair[0]?'':' soft')+'" data-admin-tab="'+pair[0]+'">'+pair[1]+'</button>').join('')+'</div>'+
      '<div id="admin-panel"><div class="empty">กำลังโหลด…</div></div>';
  }
  function pager(attr,p){
    if(!p||Number(p.total_pages||1)<=1)return '';
    return '<div class="form-actions"><button class="btn soft small" '+attr+'="'+(Number(p.page||1)-1)+'" '+(Number(p.page||1)<=1?'disabled':'')+'>ก่อนหน้า</button><span class="hint">หน้า '+esc(p.page||1)+' / '+esc(p.total_pages||1)+'</span><button class="btn soft small" '+attr+'="'+(Number(p.page||1)+1)+'" '+(Number(p.page||1)>=Number(p.total_pages||1)?'disabled':'')+'>ถัดไป</button></div>';
  }
  function questionForm(){
    const q=editingQuestionId?adminCache.editQuestion:null;
    return '<section class="panel form-panel"><div class="panel-head"><div><h3>'+(editingQuestionId?'แก้ไขข้อสอบ #'+esc(editingQuestionId):'เพิ่มข้อสอบใหม่')+'</h3><p>ระบบตรวจรูปแบบและความสัมพันธ์กับปี/หมวดวิชาที่ API</p></div>'+(editingQuestionId?'<button class="btn soft small" id="cancel-question-edit">ยกเลิกการแก้ไข</button>':'')+'</div>'+
      '<form id="admin-question-form" class="stack-form">'+
      '<div class="form-grid">'+
      '<label class="field"><span>ปีข้อสอบ (ID)</span><input name="exam_year_id" type="number" min="1" required value="'+(q?esc(q.exam_year_id):'')+'"></label>'+
      '<label class="field"><span>รหัสรายวิชา (เว้นว่างได้)</span><input name="subcategory_id" maxlength="128" value="'+(q?esc(q.subcategory_id||''):'')+'"></label>'+
      '<label class="field"><span>ความยาก</span><select name="difficulty"><option value="">—</option><option value="easy"'+(q&&q.difficulty==='easy'?' selected':'')+'>ง่าย</option><option value="medium"'+(q&&q.difficulty==='medium'?' selected':'')+'>กลาง</option><option value="hard"'+(q&&q.difficulty==='hard'?' selected':'')+'>ยาก</option></select></label>'+
      '<label class="field"><span>ตัวเลือกที่ถูก (ดัชนีเริ่ม 0)</span><select name="correct_index">'+[0,1,2,3,4,5].map(i=>'<option value="'+i+'"'+(q&&Number(q.correct_index)===i?' selected':'')+'>'+i+'</option>').join('')+'</select></label>'+
      '</div>'+
      '<label class="field"><span>โจทย์</span><textarea name="question_text" rows="3" required maxlength="10000">'+(q?esc(q.question_text):'')+'</textarea></label>'+
      '<label class="field"><span>เนื้อหาประกอบ (เว้นว่างได้)</span><textarea name="passage" rows="2" maxlength="20000">'+(q?esc(q.passage||''):'')+'</textarea></label>'+
      '<div class="form-grid">'+[0,1,2,3].map(i=>'<label class="field"><span>ตัวเลือก '+String.fromCharCode(65+i)+'</span><input name="choice_'+i+'" maxlength="500" value="'+(q&&q.choices&&q.choices[i]!=null?esc(typeof q.choices[i]==='string'?q.choices[i]:String(q.choices[i]?.text??'')):'')+'"></label>').join('')+'</div>'+
      '<label class="field"><span>เฉลย/คำอธิบาย (เว้นว่างได้)</span><textarea name="explanation" rows="2" maxlength="10000">'+(q?esc(q.explanation||''):'')+'</textarea></label>'+
      '<div class="form-actions"><button class="btn" type="submit">'+(editingQuestionId?'บันทึกการแก้ไข':'เพิ่มข้อสอบ')+'</button></div></form></section>';
  }
  async function loadAdminTab(){
    const panel=document.getElementById('admin-panel');
    if(!panel)return;
    if(!isAdmin()){panel.innerHTML='<div class="alert error">บัญชีของคุณไม่มีสิทธิ์ Admin</div>';return;}
    document.querySelectorAll('[data-admin-tab]').forEach(b=>{const active=b.dataset.adminTab===adminTab;b.className='btn small'+(active?'':' soft');});
    if(adminTab==='users'){
      const data=await window.KP_ADMIN_API.listUsers(adminCache.usersPage||1,25);
      const myId=window.KP_AUTH?.profile?.id;
      const rows=(data.users||[]).map(u=>'<tr><td>'+esc(u.display_name||'—')+'</td><td>'+esc(u.email)+'</td><td>'+esc(u.role)+'</td><td>'+esc(u.is_active?'ใช้งาน':'ปิดใช้งาน')+'</td><td>'+esc(Number(u.xp||0))+' XP</td><td>'+esc(u.created_at||'')+'</td><td>'+(u.id!==myId?'<button class="btn soft small" data-admin-user-status="'+esc(u.id)+'" data-active="'+(u.is_active?0:1)+'">'+(u.is_active?'ปิดใช้งาน':'เปิดใช้งาน')+'</button>':'—')+'</td></tr>').join('');
      panel.innerHTML=(rows?'<div class="table-wrap"><table><thead><tr><th>ชื่อ</th><th>อีเมล</th><th>บทบาท</th><th>สถานะ</th><th>XP</th><th>สร้างเมื่อ</th><th>การทำรายการ</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty">ยังไม่มีสมาชิกในระบบ</div>')+pager('data-admin-users-page',data.pagination);
    }else if(adminTab==='questions'){
      panel.innerHTML='<div class="empty">กำลังโหลดคลังข้อสอบ…</div>';
      try{years=await fetchYears();}catch{if(!years.length)years=[];}
      const data=await window.KP_ADMIN_API.listQuestions(adminCache.questionsPage||1,25,adminCache.questionsYear||null);
      adminCache.questions=data;
      const rows=(data.questions||[]).map(q=>{
        const choices=(q.choices||[]).map(c=>typeof c==='string'?c:String(c?.text??''));
        return '<tr><td>'+esc(q.id)+'</td><td>'+esc(String(q.question_text||'').slice(0,60))+'…</td><td>'+esc(String(choices[Number(q.correct_index)]||'—'))+'</td><td>'+esc(q.year_be||'—')+'</td><td>'+esc(q.is_active?'แสดง':'ซ่อน')+'</td><td><button class="btn soft small" data-admin-q-edit="'+esc(q.id)+'">แก้ไข</button> <button class="btn soft small" data-admin-q-status="'+esc(q.id)+'" data-active="'+(q.is_active?0:1)+'">'+(q.is_active?'ซ่อน':'แสดง')+'</button></td></tr>';
      }).join('');
      const yearOptions=years.map(y=>'<option value="'+esc(y.id)+'"'+(String(adminCache.questionsYear||'')===String(y.id)?' selected':'')+'>'+esc(y.label)+'</option>').join('');
      panel.innerHTML='<div class="filter-row"><label class="field"><span>กรองตามปีข้อสอบ</span><select id="admin-year-filter"><option value="">ทุกปี</option>'+yearOptions+'</select></label></div>'+
        (rows?'<div class="table-wrap"><table><thead><tr><th>ID</th><th>โจทย์</th><th>เฉลย</th><th>ปี พ.ศ.</th><th>สถานะ</th><th>การทำรายการ</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty">ยังไม่มีข้อสอบในตัวกรองนี้</div>')+
        pager('data-admin-questions-page',data.pagination)+questionForm();
    }else{
      const status=adminCache.paymentsStatus||'awaiting_verification';
      const data=await window.KP_ADMIN_API.listPayments(adminCache.paymentsPage||1,25,status);
      const rows=(data.orders||[]).map(o=>'<tr><td class="mono">'+esc(String(o.id||'').slice(0,8))+'…</td><td>'+esc(o.user_email||o.user_id)+'</td><td>'+esc(o.package_name||o.package_id)+'</td><td>'+esc(Number(o.amount_thb||0).toLocaleString('th-TH'))+' ฿</td><td>'+esc(ORDER_STATUS_TH[o.status]||o.status)+'</td><td class="mono">'+esc(o.payment_reference||'—')+'</td><td>'+(o.status==='awaiting_verification'?'<button class="btn small" data-admin-payment-confirm="'+esc(o.id)+'">ยืนยัน</button> <button class="btn soft small" data-admin-payment-reject="'+esc(o.id)+'">ปฏิเสธ</button>':'—')+'</td></tr>').join('');
      const statusOptions=['awaiting_verification','paid','pending','cancelled','expired','rejected'].map(s=>'<option value="'+s+'"'+(s===status?' selected':'')+'>'+esc(ORDER_STATUS_TH[s])+'</option>').join('');
      panel.innerHTML='<div class="filter-row"><label class="field"><span>สถานะคำสั่งซื้อ</span><select id="admin-payment-status">'+statusOptions+'</select></label></div>'+
        (rows?'<div class="table-wrap"><table><thead><tr><th>คำสั่งซื้อ</th><th>ผู้ซื้อ</th><th>แพ็กเกจ</th><th>จำนวนเงิน</th><th>สถานะ</th><th>เลขอ้างอิง</th><th>การทำรายการ</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty">ไม่มีคำสั่งซื้อในสถานะนี้</div>')+pager('data-admin-payments-page',data.pagination);
    }
  }
  async function setUserStatus(button){
    button.disabled=true;
    try{
      await window.KP_ADMIN_API.updateUserStatus(button.dataset.adminUserStatus,button.dataset.active==='1');
      notify('บันทึกสถานะสมาชิกแล้ว');await loadAdminTab();
    }catch(error){button.disabled=false;notify(error.message||'บันทึกสถานะไม่สำเร็จ');}
  }
  async function editQuestionById(id){
    const q=(adminCache.questions?.questions||[]).find(item=>String(item.id)===String(id));
    if(!q){notify('ไม่พบข้อสอบในหน้านี้ กรุณาค้นหาจากหน้าที่มีข้อสอบนี้');return;}
    editingQuestionId=q.id;
    adminCache.editQuestion=q;
    loadAdminTab().catch(err=>notify(err.message));
  }
  async function setQuestionStatus(button){
    button.disabled=true;
    try{
      await window.KP_ADMIN_API.updateQuestionStatus(button.dataset.adminQStatus,button.dataset.active==='1');
      notify('บันทึกสถานะข้อสอบแล้ว');await loadAdminTab();
    }catch(error){button.disabled=false;notify(error.message||'บันทึกสถานะไม่สำเร็จ');}
  }
  async function decidePayment(orderId,confirm){
    let reason=null;
    if(!confirm){reason=window.prompt('เหตุผลที่ปฏิเสธ (บันทึกในประวัติการตรวจสอบ)','เลขอ้างอิงไม่ถูกต้อง');if(reason===null)return;}
    if(!window.confirm((confirm?'ยืนยัน':'ปฏิเสธ')+'คำสั่งซื้อนี้หรือไม่? การทำรายการถูกบันทึกประวัติการตรวจ'))return;
    try{
      if(confirm)await window.KP_ADMIN_API.confirmPayment(orderId);
      else await window.KP_ADMIN_API.rejectPayment(orderId,reason);
      notify((confirm?'ยืนยัน':'ปฏิเสธ')+'การชำระเงินแล้ว');await loadAdminTab();
    }catch(error){notify(error.message||'ทำรายการไม่สำเร็จ');}
  }
  function byYear(){
    const groups=catalog.subject_groups||[];
    const subjects=catalog.subcategories||[];
    return intro('ฝึกสอบตามรายวิชา','เลือกวิชาที่ต้องการฝึก ระบบจะแสดงจำนวนข้อสอบที่มีอยู่จริงในฐานข้อมูล')+
      (groups.length?groups.map(group=>{
        const items=subjects.filter(subject=>subject.subject_group_id===group.id);
        if(!items.length)return '';
        return `<section class="subject-section"><div class="section-head"><div><h3>${esc(group.name)}</h3><p>${Number(group.question_count||0)} ข้อในหมวดนี้</p></div></div><div class="subject-grid">${items.map(subject=>{
          const count=Number(subject.question_count||0);
          const yearId=subject.latest_exam_year_id;
          const canStart=count>=10&&yearId;
          return `<article class="panel subject"><span class="badge gray">${count} ข้อในคลัง</span><h3>${esc(subject.name)}</h3><p>${count?'เลือกฝึกจากข้อสอบที่มีในฐานข้อมูล':'ยังไม่มีข้อสอบในรายวิชานี้'}</p><div class="subject-meta"><span>${count?'พร้อมฝึก':'รอเพิ่มข้อสอบ'}</span><span>${canStart?'เริ่มได้ 10 ข้อ':'ยังไม่ครบ 10 ข้อ'}</span></div><button class="btn ${canStart?'':'outline'}" data-practice-subject="${esc(subject.id)}" data-practice-year="${esc(yearId||'')}" ${canStart?'':'disabled'}>${canStart?'เริ่มฝึก 10 ข้อ':'ยังไม่พร้อม'}</button></article>`;
        }).join('')}</div></section>`;
      }).join(''):'<div class="panel empty">ยังไม่พบรายวิชาในฐานข้อมูล</div>')+
      '<div class="alert info">ขณะนี้มีโครงสร้างรายวิชา 20 รายการ จำนวนข้อสอบจะแสดงตามข้อมูลจริง แต่ละวิชาที่มีอย่างน้อย 10 ข้อจึงจะเริ่มฝึกได้</div>';
  }
  function formatExamDate(value){
    if(!value)return 'ไม่ระบุวันที่';
    const date=new Date(value+'T00:00:00+07:00');
    return Number.isNaN(date.getTime())?esc(value):new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(date);
  }
  function mock(){
    return intro('คลังข้อสอบ','เลือกชุดข้อสอบตามรอบวันเดือนปี และจำนวนข้อที่บันทึกอยู่ในฐานข้อมูล')+
      (examSets.length?'<div class="subject-grid">'+examSets.map(set=>{
        const count=Number(set.question_count||0);
        const defaultCount=Math.min(Number(set.default_question_count||50),50);
        return `<article class="panel subject"><span class="badge">${esc(set.session_label||'ชุดข้อสอบ')}</span><h3>${esc(set.title)}</h3><p>${formatExamDate(set.exam_date)} • พ.ศ. ${esc(set.year_be)}</p><div class="subject-meta"><span>จำนวนข้อสอบในชุด</span><strong>${count} ข้อ</strong></div><div class="subject-meta"><span>รูปแบบจำลอง</span><span>${defaultCount} ข้อ • 60 นาที</span></div><button class="btn" data-start-set="${esc(set.id)}" data-set-year="${esc(set.exam_year_id)}" data-set-count="${defaultCount}" ${count>=defaultCount?'':'disabled'}>${count>=defaultCount?'เริ่มจำลองสนามจริง':'ข้อสอบยังไม่ครบจำนวน'}</button><small class="hint">${set.source_status==='user_supplied_unverified'?'ชุดเริ่มต้นจากไฟล์ผู้ใช้ • แหล่งที่มายังไม่ยืนยัน':''}</small></article>`;
      }).join('')+'</div>':'<div class="panel empty"><strong>ยังไม่มีชุดข้อสอบ</strong>เมื่อมีการนำเข้าชุดข้อสอบแล้ว รายการจะแสดงที่นี่โดยอัตโนมัติ</div>')+
      '<div class="alert info">จำนวนข้อสอบและวันที่แสดงจากฐานข้อมูลโดยตรง ไม่มีตัวเลือกแบบดอปดาวน์</div>';
  }
  function bank(){
    const groups=catalog.subject_groups||[];
    const counts=Object.fromEntries(groups.map(group=>[group.id,Number(group.question_count||0)]));
    const blueprint=[
      {id:'verbal',name:'ความสามารถด้านภาษาไทย',count:25},
      {id:'numerical',name:'ความสามารถด้านการคิดคำนวณ',count:25},
      {id:'english',name:'ความสามารถด้านภาษาอังกฤษ',count:25},
      {id:'civil-service',name:'กฎหมายและความรู้การเป็นข้าราชการที่ดี',count:25}
    ];
    const ready=blueprint.every(section=>(counts[section.id]||0)>=section.count);
    return intro('จำลองสนามจริง','ข้อสอบ 100 ข้อจากคลังหลายปี จัดสัดส่วนตาม Blueprint พร้อมจับเวลา 180 นาทีและพักสอบได้')+
      '<div class="subject-grid">'+blueprint.map(section=>`<article class="panel subject"><span class="badge gray">${section.count} ข้อ</span><h3>${esc(section.name)}</h3><p>มีข้อสอบในคลัง ${counts[section.id]||0} ข้อ</p><div class="subject-meta"><span>${(counts[section.id]||0)>=section.count?'พร้อมใช้งาน':'ข้อสอบยังไม่ครบ'}</span><strong>ต้องใช้ ${section.count}</strong></div></article>`).join('')+'</div>'+
      '<section class="panel form-panel"><div class="panel-head"><div><h3>สนามสอบจำลอง ก.พ.</h3><p>วิเคราะห์ 50 ข้อ • ภาษาอังกฤษ 25 ข้อ • กฎหมาย 25 ข้อ</p><p class="hint">แบ่งเป็นภาษาไทย 25 + คิดคำนวณ 25 • ระบบบันทึกคำตอบอัตโนมัติ</p></div><span class="badge">180 นาที</span></div><div class="form-actions"><button class="btn" id="start-full-simulation" '+(ready?'':'disabled')+'>'+(ready?'เริ่มจำลองสนามจริง 100 ข้อ':'คลังข้อสอบยังไม่ครบตาม Blueprint')+'</button></div></section>'+
      '<div class="alert info">ระบบจะเลือกข้อสอบจากทุกปีที่เปิดใช้งาน โดยไม่ใช้ข้อซ้ำภายในชุดเดียวกัน และบันทึกลำดับข้อไว้กับประวัติการสอบ</div>';
  }
  function results(){return intro('ผลการสอบ','ดูคะแนนย้อนหลัง วิเคราะห์ผลรายวิชา และวางแผนทบทวน')+
    '<div id="results-summary" class="stats"><div class="panel">กำลังโหลดสรุปผลการสอบ…</div></div>'+
    '<div class="section-head"><div><h3>ประวัติการสอบ</h3><p>แสดงเฉพาะประวัติของบัญชีที่เข้าสู่ระบบ</p></div></div>'+
    '<div id="history-panel" class="panel"><div class="empty">กำลังโหลดประวัติการสอบ…</div></div>'+
    '<div id="results-analytics"></div>';}
  function memberRoleMarkup(){const profile=window.KP_AUTH?.profile;const role=profile?.role;if(role==='admin')return '<span id="member-role-badge" class="badge">Admin</span>';if(window.KP_AUTH?.authenticated&&role==='user')return '<span id="member-role-badge" class="badge gray">User</span>';return '<span id="member-role-badge" class="badge gray">Guest</span>';}
  function member(){return intro('สมาชิกและแพ็กเกจ','จัดการบัญชี ตรวจสอบสิทธิ์ และดูแพ็กเกจการใช้งานจาก API จริง')+
    '<section class="panel"><div class="panel-head"><div><h3>ข้อมูลบัญชี</h3><p>สถานะการเข้าสู่ระบบและสิทธิ์ปัจจุบัน</p></div><div class="member-badges">'+memberRoleMarkup()+'<span id="member-plan-badge" class="badge gray">—</span></div></div><div class="alert">เข้าสู่ระบบด้วย Google ได้จากปุ่มด้านบนของหน้าเว็บ แพ็กเกจ ราคา และสิทธิ์ที่แสดงมาจากฐานข้อมูลจริง</div></section>'+
    '<div id="member-order-flow"></div>'+
    '<div class="section-head"><div><h3>แพ็กเกจสมาชิก</h3><p>สั่งซื้อได้เฉพาะแพ็กเกจที่ระบบเปิดขาย หลังแจ้งชำระเงิน Admin จะตรวจสอบและเปิดสิทธิ์ให้</p></div></div>'+
    '<div id="member-plans" class="plan-grid"><div class="panel">กำลังโหลดแพ็กเกจ…</div></div>'+
    '<div class="section-head"><div><h3>คำสั่งซื้อล่าสุดของคุณ</h3><p>สถานะการชำระเงินจากระบบโดยตรง</p></div></div>'+
    '<div id="member-orders" class="panel"><div class="empty">กำลังโหลดคำสั่งซื้อ…</div></div>';}
  const views={dashboard,'by-year':byYear,mock,bank,results,member,admin};
  function closeMenu(){sidebar.classList.remove('open');scrim.classList.remove('show');}
  async function show(key){
    if(!views[key])key='dashboard';
    const requestId=++viewRequestId;
    root.innerHTML=views[key]();
    document.getElementById('page-title').textContent=titles[key];
    document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===key));
    closeMenu();
    try{
      if(key==='by-year'){
        const [nextCatalog,nextYears]=await Promise.all([fetchCatalog(),fetchYears()]);
        catalog=nextCatalog;years=nextYears;
      }else if(key==='bank'){
        catalog=await fetchCatalog();
      }else if(key==='mock'){
        examSets=await fetchExamSets();
      }
      if(requestId===viewRequestId)root.innerHTML=views[key]();
    }catch(err){
      if(requestId===viewRequestId){
        root.innerHTML+=`<div class="alert error">โหลดข้อมูลไม่สำเร็จ: ${esc(err.message)}</div>`;
        notify('โหลดข้อมูลไม่สำเร็จ: '+err.message);
      }
    }
    if(key==='results'){loadResults(1).catch(err=>{const panel=document.getElementById('history-panel');if(panel)panel.textContent='โหลดประวัติไม่สำเร็จ: '+err.message;});loadAnalytics().catch(()=>{});}
    if(key==='dashboard')loadDashboard().catch(err=>notify('โหลดสถิติไม่สำเร็จ: '+err.message));
    if(key==='member')loadMember().catch(err=>notify('โหลดข้อมูลสมาชิกไม่สำเร็จ: '+err.message));
    if(key==='admin')loadAdminTab().catch(err=>notify('โหลดข้อมูลจัดการระบบไม่สำเร็จ: '+err.message));
  }
  document.getElementById('main-nav').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)show(b.dataset.view);});
  window.addEventListener('kp-auth-state',event=>{
    const adminNav=document.getElementById('admin-nav-item');
    if(adminNav)adminNav.style.display=event.detail?.authenticated&&event.detail?.profile?.role==='admin'?'':'none';
    const badge=document.getElementById('member-role-badge');
    if(!badge)return;
    const profile=event.detail?.profile;const role=profile?.role;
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
    const selected=attemptAnswers[String(q.id)];
    const isPaused=activeAttempt.status==='paused';
    const remaining=isPaused?Number(activeAttempt.remainingSeconds||0):activeAttempt.deadlineAt?Math.max(0,Math.ceil((Date.parse(activeAttempt.deadlineAt)-Date.now())/1000)):null;
    const clock=remaining===null?'ไม่จำกัดเวลา':(isPaused?'พักสอบ • ':'')+String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
    const modeLabel=activeAttempt.mode==='full_simulation'?'จำลองสนามจริง 100 ข้อ':activeAttempt.mode==='simulation'?'Mock Exam':'กำลังทำข้อสอบ';
    const saveLabel=autosaveState==='saving'?'กำลังบันทึก…':autosaveState==='pending'?'รอบันทึก…':autosaveState==='error'?'บันทึกไม่สำเร็จ':'บันทึกแล้ว';
    root.innerHTML=`<div class="exam-toolbar"><button class="btn soft small" id="exit-attempt">ออกจากข้อสอบ</button><span class="badge">${modeLabel}</span>${activeAttempt.mode==='full_simulation'?'<button class="btn soft small" id="toggle-pause-attempt">'+(isPaused?'ทำข้อสอบต่อ':'พักสอบ')+'</button>':''}<span class="exam-progress">ข้อ ${currentQuestionIndex+1} / ${activeAttempt.questions.length}</span><strong id="exam-clock" class="badge">${clock}</strong></div>
      <div class="exam-progress-track"><span style="width:${((currentQuestionIndex+1)/activeAttempt.questions.length)*100}%"></span></div>
      <section class="panel exam-panel"><div class="exam-question-meta"><span>${q.subjectGroup?esc(q.subjectGroup):q.subject?esc(q.subject):'ข้อสอบ ก.พ.'}</span><span>ข้อที่ ${currentQuestionIndex+1}</span></div>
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
        await window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers());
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
    if(!window.KP_AUTH?.authenticated){panel.innerHTML='<div class="empty"><strong>กรุณาเข้าสู่ระบบ</strong>ประวัติการสอบจะแสดงเฉพาะบัญชีที่เข้าสู่ระบบ</div>';return;}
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
        questionCount:count,mode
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
      const result=await window.KP_EXAM_ENGINE.submitAttempt(activeAttempt.id,currentAnswers());
      const data=result.result||result;
      const score=Number(data.score??data.correct_count);
      const total=Number(data.total??activeAttempt.questions.length);
      const percentage=Number(data.percentage??(total?score/total*100:0));
      const expired=data.status==="expired";
      root.innerHTML=`<div class="page-intro"><div><h2>${expired?"หมดเวลาสอบ":"ผลการสอบ"}</h2><p>${expired?"ระบบปิดรับคำตอบและบันทึกคะแนนจากคำตอบที่บันทึกไว้":"ระบบตรวจคะแนนจาก Server แล้ว"}</p></div></div>
        <section class="panel result-summary"><div class="result-score">${Number.isFinite(score)?score:"—"} <small>/ ${Number.isFinite(total)?total:activeAttempt.questions.length}</small></div>
        <h3>คะแนนที่ได้</h3><div class="result-percent">${Number.isFinite(percentage)?percentage.toFixed(1):"—"}%</div>
        <p class="muted">Attempt ID: ${esc(activeAttempt.id)}</p><button class="btn" id="return-history">ดูประวัติการสอบ</button></section>`;
      activeAttempt=null;attemptAnswers={};notify(expired?"บันทึกผลเมื่อหมดเวลาแล้ว":"บันทึกผลการสอบแล้ว");
    }catch(error){
      notify(error.message||"ส่งข้อสอบไม่สำเร็จ กรุณาลองอีกครั้ง");
      if(button){button.disabled=false;button.textContent="ตรวจทานและส่งข้อสอบ";}
      if(activeAttempt?.deadlineAt&&Date.parse(activeAttempt.deadlineAt)<=Date.now())setTimeout(()=>submitAttempt(true),1000);
    }finally{submitting=false;}
  }
  root.addEventListener('change',e=>{
    if(e.target.id==='admin-year-filter'){adminCache.questionsYear=e.target.value||null;adminCache.questionsPage=1;loadAdminTab().catch(err=>notify(err.message));return;}
    if(e.target.id==='admin-payment-status'){adminCache.paymentsStatus=e.target.value;adminCache.paymentsPage=1;loadAdminTab().catch(err=>notify(err.message));return;}
    if(e.target.matches('input[name="exam-answer"]')&&activeAttempt){
      const q=activeAttempt.questions[currentQuestionIndex];
      attemptAnswers[String(q.id)]=Number(e.target.value);
      queueAutosave();
    }
  });
  root.addEventListener('submit',async e=>{
    if(e.target.id==='payment-reference-form'){
      e.preventDefault();
      const reference=String(document.getElementById('payment-reference')?.value||'').trim();
      if(!orderFlow||!reference)return;
      const button=e.target.querySelector('button[type="submit"]');
      if(button){button.disabled=true;button.textContent='กำลังส่งข้อมูล…';}
      try{
        await window.KP_ACCOUNT_API.claimOrder(orderFlow.order.id,reference);
        orderFlow=null;
        notify('แจ้งชำระเงินแล้ว รอทีมงานตรวจสอบ');
        await loadMember();
      }catch(error){notify(error.message||'แจ้งชำระเงินไม่สำเร็จ');renderOrderFlow();}
      return;
    }
    if(e.target.id==='admin-question-form'){
      e.preventDefault();
      const form=e.target;
      const fd=new FormData(form);
      const value={
        exam_year_id:fd.get('exam_year_id'),
        subcategory_id:String(fd.get('subcategory_id')||'').trim(),
        question_text:String(fd.get('question_text')||'').trim(),
        passage:String(fd.get('passage')||'').trim(),
        choices:[0,1,2,3].map(i=>String(fd.get('choice_'+i)||'').trim()).filter(Boolean),
        correct_index:Number(fd.get('correct_index')),
        difficulty:String(fd.get('difficulty')||'')||null,
        explanation:String(fd.get('explanation')||'').trim()||null
      };
      const wasEditing=!!editingQuestionId;
      const submitButton=form.querySelector('button[type="submit"]');
      if(submitButton){submitButton.disabled=true;submitButton.textContent='กำลังบันทึก…';}
      try{
        if(wasEditing)await window.KP_ADMIN_API.updateQuestion(editingQuestionId,value);
        else await window.KP_ADMIN_API.createQuestion(value);
        editingQuestionId=null;adminCache.editQuestion=null;
        notify(wasEditing?'บันทึกการแก้ไขข้อสอบแล้ว':'เพิ่มข้อสอบแล้ว');
        await loadAdminTab();
      }catch(error){
        notify(error.message||'บันทึกข้อสอบไม่สำเร็จ');
        if(submitButton){submitButton.disabled=false;submitButton.textContent=wasEditing?'บันทึกการแก้ไข':'เพิ่มข้อสอบ';}
      }
    }
  });
  root.addEventListener('click',async e=>{
    const go=e.target.closest('[data-go]');
    if(go){show(go.dataset.go);return;}
    const setButton=e.target.closest('[data-start-set]');
    if(setButton){beginAttempt('simulation',{examSetId:Number(setButton.dataset.startSet),examYearId:Number(setButton.dataset.setYear),questionCount:Number(setButton.dataset.setCount),button:setButton});return;}
    const subjectButton=e.target.closest('[data-practice-subject]');
    if(subjectButton){beginAttempt('practice',{subcategoryId:subjectButton.dataset.practiceSubject,examYearId:Number(subjectButton.dataset.practiceYear),questionCount:10,button:subjectButton});return;}
    if(e.target.id==='start-practice'){beginAttempt('practice');return;}
    if(e.target.id==='start-mock'){beginAttempt('simulation');return;}
    if(e.target.id==='start-full-simulation'){beginAttempt('full_simulation',{questionCount:100,button:e.target});return;}
    if(e.target.id==='toggle-pause-attempt'&&activeAttempt){
      const button=e.target;
      button.disabled=true;
      try{
        clearTimeout(autosaveTimer);autosaveQueued=false;autosaveSequence++;
        while(autosaveInFlight)await new Promise(resolve=>setTimeout(resolve,25));
        clearTimeout(autosaveTimer);autosaveQueued=false;
        if(activeAttempt.status==='paused'){
          activeAttempt=await window.KP_EXAM_ENGINE.continueAttempt(activeAttempt.id);
          attemptAnswers={};
          activeAttempt.questions.forEach(q=>{if(q.selectedIndex!==null)attemptAnswers[String(q.id)]=q.selectedIndex;});
          notify('กลับเข้าสู่สนามสอบแล้ว');
          renderAttempt();startCountdown();
        }else{
          await window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers());
          const paused=await window.KP_EXAM_ENGINE.pauseAttempt(activeAttempt.id);
          activeAttempt.status='paused';
          activeAttempt.remainingSeconds=paused.remaining_seconds;
          activeAttempt.deadlineAt=null;
          notify('พักสนามสอบแล้ว เวลาที่เหลือถูกบันทึกไว้');
          clearInterval(countdownTimer);renderAttempt();
        }
      }catch(error){notify(error.message||'ไม่สามารถเปลี่ยนสถานะสนามสอบได้');renderAttempt();}
      return;
    }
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
          if(activeAttempt.status!=='paused')await window.KP_EXAM_ENGINE.saveAnswers(activeAttempt.id,currentAnswers());
          clearInterval(countdownTimer);activeAttempt=null;attemptAnswers={};show('results');
        }catch(error){
          if(String(error.message||'').includes('หมดเวลา')){await submitAttempt(true);}
          else notify('ยังออกจากข้อสอบไม่ได้ เพราะบันทึกคำตอบล่าสุดไม่สำเร็จ: '+(error.message||'ลองอีกครั้ง'));
        }
      }
      return;
    }
    if(e.target.id==='return-practice'){show('by-year');return;}
    if(e.target.id==='return-history'){show('results');return;}
    const buyButton=e.target.closest('[data-buy-package]');
    if(buyButton){beginOrder(buyButton.dataset.buyPackage,buyButton);return;}
    const cancelOrderButton=e.target.closest('[data-cancel-order]');
    if(cancelOrderButton&&!cancelOrderButton.disabled){cancelOrderById(cancelOrderButton.dataset.cancelOrder);return;}
    if(e.target.id==='cancel-order-flow'){cancelOrderById(orderFlow?.order?.id);return;}
    const adminTabButton=e.target.closest('[data-admin-tab]');
    if(adminTabButton){adminTab=adminTabButton.dataset.adminTab;editingQuestionId=null;adminCache.editQuestion=null;loadAdminTab().catch(err=>notify(err.message));return;}
    const userStatusButton=e.target.closest('[data-admin-user-status]');
    if(userStatusButton){setUserStatus(userStatusButton);return;}
    const qEditButton=e.target.closest('[data-admin-q-edit]');
    if(qEditButton){editQuestionById(qEditButton.dataset.adminQEdit);return;}
    const qStatusButton=e.target.closest('[data-admin-q-status]');
    if(qStatusButton){setQuestionStatus(qStatusButton);return;}
    const payConfirmButton=e.target.closest('[data-admin-payment-confirm]');
    if(payConfirmButton){decidePayment(payConfirmButton.dataset.adminPaymentConfirm,true);return;}
    const payRejectButton=e.target.closest('[data-admin-payment-reject]');
    if(payRejectButton){decidePayment(payRejectButton.dataset.adminPaymentReject,false);return;}
    if(e.target.id==='cancel-question-edit'){editingQuestionId=null;adminCache.editQuestion=null;loadAdminTab().catch(err=>notify(err.message));return;}
    const usersPage=e.target.closest('[data-admin-users-page]');
    if(usersPage&&!usersPage.disabled){adminCache.usersPage=Math.max(1,Number(usersPage.dataset.adminUsersPage));loadAdminTab().catch(err=>notify(err.message));return;}
    const questionsPage=e.target.closest('[data-admin-questions-page]');
    if(questionsPage&&!questionsPage.disabled){adminCache.questionsPage=Math.max(1,Number(questionsPage.dataset.adminQuestionsPage));loadAdminTab().catch(err=>notify(err.message));return;}
    const paymentsPage=e.target.closest('[data-admin-payments-page]');
    if(paymentsPage&&!paymentsPage.disabled){adminCache.paymentsPage=Math.max(1,Number(paymentsPage.dataset.adminPaymentsPage));loadAdminTab().catch(err=>notify(err.message));return;}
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