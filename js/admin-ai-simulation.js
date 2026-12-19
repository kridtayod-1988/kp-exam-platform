(() => {
  const config=window.KP_CONFIG||{};
  const api=String(config.apiBaseUrl||"").replace(/\/$/,"");
  const $=id=>document.getElementById(id);
  let csrf="";
  let groups=[];
  let subcategories=[];
  let currentBatch=null;
  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  function message(text,type=""){const node=$("generate-status");node.textContent=text;node.className="status-note "+type;}
  async function request(path,{method="GET",body}={}){
    const headers={Accept:"application/json"};
    if(body){headers["Content-Type"]="application/json";headers["X-CSRF-Token"]=csrf;}
    const response=await fetch(api+path,{method,headers,credentials:"include",cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.message||payload.error||"HTTP "+response.status);
    return payload.data??payload;
  }
  async function checkAdmin(){
    const response=await fetch(api+"/api/auth/session",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"}});
    if(!response.ok)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Admin");
    const session=await response.json();
    if(!session.authenticated||session.profile?.role!=="admin"||!session.csrf_token)throw new Error("บัญชีนี้ไม่มีสิทธิ์ Admin");
    csrf=session.csrf_token;
    $("auth-message").textContent="เข้าสู่ระบบในสิทธิ์ Admin แล้ว";
    $("auth-message").className="admin-card success";
    $("admin-content").hidden=false;
  }
  function renderGroups(){
    $("subject-group").innerHTML=groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join("");
    renderSubcategories();
  }
  function renderSubcategories(){
    const groupId=$("subject-group").value;
    const items=subcategories.filter(s=>s.subject_group_id===groupId);
    $("subcategory").innerHTML='<option value="">ทุกหมวดย่อยในหมวดนี้</option>'+items.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("");
  }
  async function loadCatalog(){
    const data=await request("/api/admin/ai-simulation/catalog");
    groups=data.subject_groups||[];
    subcategories=data.subcategories||[];
    renderGroups();
  }
  async function loadBatches(){
    const data=await request("/api/admin/ai-simulation/batches?limit=50");
    const batches=data.batches||[];
    $("batch-list").innerHTML=batches.length?batches.map(batch=>{
      const statusLabels={draft:"ฉบับร่าง",reviewing:"รอตรวจ",approved:"อนุมัติแล้ว",rejected:"ไม่อนุมัติ",published:"เผยแพร่แล้ว"};
      return '<article class="batch-row"><h3>'+esc(batch.subject_group_name)+' • '+esc(batch.subcategory_name||"ทุกหมวดย่อย")+'</h3><p>'+esc(batch.id)+'</p><p>สถานะ: '+esc(statusLabels[batch.status]||batch.status)+' • '+Number(batch.approved_count||0)+'/'+Number(batch.requested_count||0)+' อนุมัติ</p><p>สร้างเมื่อ: '+esc(batch.created_at)+'</p><div class="review-actions"><button class="btn soft small" data-review-batch="'+esc(batch.id)+'">ตรวจข้อสอบ</button>'+(batch.status==="approved"?'<button class="btn small" data-publish-batch="'+esc(batch.id)+'">เผยแพร่ชุด</button>':"")+'</div></article>';
    }).join(""):'<div class="empty">ยังไม่มีชุดข้อสอบ AI</div>';
  }
  function renderQuestions(batchId,questions){
    currentBatch=batchId;
    $("review-area").innerHTML='<h2>ตรวจสอบข้อสอบ • '+esc(batchId)+'</h2>'+questions.map((q,index)=>{
      const choices=Array.isArray(q.choices)?q.choices:[];
      return '<article class="review-card" data-question-id="'+q.id+'"><h3>ข้อ '+(index+1)+' • '+esc(q.review_status)+'</h3>'+
        '<div class="admin-field"><label>โจทย์</label><textarea data-field="question_text">'+esc(q.question_text)+'</textarea></div>'+
        '<div class="admin-field"><label>เนื้อเรื่อง/ข้อมูลประกอบ (ถ้ามี)</label><textarea data-field="passage">'+esc(q.passage||"")+'</textarea></div>'+
        '<div class="admin-field"><label>ตัวเลือก (JSON Array)</label><textarea data-field="choices">'+esc(JSON.stringify(choices))+'</textarea></div>'+
        '<div class="review-grid"><div class="admin-field"><label>ดัชนีคำตอบที่ถูกต้อง (เริ่มจาก 0)</label><input data-field="correct_index" type="number" min="0" max="5" value="'+q.correct_index+'"></div>'+
        '<div class="admin-field"><label>ระดับความยาก</label><select data-field="difficulty">'+["easy","medium","hard"].map(v=>'<option value="'+v+'" '+(q.difficulty===v?"selected":"")+'>'+v+'</option>').join("")+'</select></div></div>'+
        '<div class="admin-field"><label>คำอธิบายเฉลย</label><textarea data-field="explanation">'+esc(q.explanation)+'</textarea></div>'+
        '<div class="review-grid"><div class="admin-field"><label>ผลการตรวจ</label><select data-field="review_status">'+["pending","approved","rejected","needs_revision"].map(v=>'<option value="'+v+'" '+(q.review_status===v?"selected":"")+'>'+v+'</option>').join("")+'</select></div>'+
        '<div class="admin-field"><label>หมายเหตุผู้ตรวจ</label><input data-field="review_note" value="'+esc(q.review_note||"")+'"></div></div>'+
        '<div class="review-actions"><button class="btn soft small" data-save-question="'+q.id+'">บันทึกการตรวจ</button></div></article>';
    }).join("")+
    '<div class="review-actions"><button class="btn" id="approve-batch" data-batch-id="'+esc(batchId)+'">อนุมัติทั้งชุด</button><span class="hint">ทุกข้อจะต้องเป็น approved ก่อนอนุมัติชุด</span></div>';
  }
  async function openBatch(batchId){
    const data=await request("/api/admin/ai-simulation/questions?batch_id="+encodeURIComponent(batchId));
    renderQuestions(batchId,data.questions||[]);
  }
  async function generate(){
    const button=$("generate-button");
    button.disabled=true;
    message("กำลังส่งคำขอให้ Gemini…");
    try{
      const data=await request("/api/admin/ai-simulation/generate",{method:"POST",body:{
        subject_group_id:$("subject-group").value,
        subcategory_id:$("subcategory").value||null,
        count:Number($("question-count").value),
        difficulty:$("difficulty").value,
        provider:"gemini"
      }});
      message("สร้างข้อสอบ "+data.generated_count+" ข้อแล้ว • สถานะรอตรวจสอบ","success");
      await loadBatches();
      await openBatch(data.batch_id);
    }catch(error){message(error.message,"error");}
    finally{button.disabled=false;}
  }
  async function saveQuestion(button){
    const card=button.closest("[data-question-id]");
    const get=name=>card.querySelector('[data-field="'+name+'"]').value;
    let choices;
    try{choices=JSON.parse(get("choices"));}catch{throw new Error("ตัวเลือกต้องเป็น JSON Array ที่ถูกต้อง");}
    await request("/api/admin/ai-simulation/questions/"+card.dataset.questionId,{method:"PATCH",body:{
      question_text:get("question_text"),
      passage:get("passage")||null,
      choices,
      correct_index:Number(get("correct_index")),
      explanation:get("explanation"),
      difficulty:get("difficulty"),
      review_status:get("review_status"),
      review_note:get("review_note")
    }});
    message("บันทึกผลตรวจข้อสอบแล้ว","success");
    await loadBatches();
  }
  async function approveBatch(batchId){
    await request("/api/admin/ai-simulation/batches/"+encodeURIComponent(batchId)+"/approve",{method:"POST",body:{}});
    message("อนุมัติชุดข้อสอบแล้ว สามารถเผยแพร่ได้","success");
    await loadBatches();
  }
  async function publishBatch(batchId){
    await request("/api/admin/ai-simulation/batches/"+encodeURIComponent(batchId)+"/publish",{method:"POST",body:{}});
    message("เผยแพร่ชุดข้อสอบ AI แล้ว","success");
    await loadBatches();
  }
  $("subject-group").addEventListener("change",renderSubcategories);
  $("generate-button").addEventListener("click",()=>generate());
  $("refresh-batches").addEventListener("click",()=>loadBatches().catch(e=>message(e.message,"error")));
  $("batch-list").addEventListener("click",async event=>{
    const review=event.target.closest("[data-review-batch]");
    const publish=event.target.closest("[data-publish-batch]");
    try{
      if(review)await openBatch(review.dataset.reviewBatch);
      if(publish)await publishBatch(publish.dataset.publishBatch);
    }catch(error){message(error.message,"error");}
  });
  $("review-area").addEventListener("click",async event=>{
    const save=event.target.closest("[data-save-question]");
    const approve=event.target.closest("#approve-batch");
    try{
      if(save)await saveQuestion(save);
      if(approve)await approveBatch(approve.dataset.batchId);
    }catch(error){message(error.message,"error");}
  });
  (async()=>{
    try{await checkAdmin();await loadCatalog();await loadBatches();}
    catch(error){$("auth-message").textContent=error.message;$("auth-message").className="admin-card error";}
  })();
})();
