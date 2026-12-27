# Practice Bank GAP-057 — Staging Proposal

Status: proposal only. No D1 rows, mappings, Blueprint status, Practice Set status, Feature Flag, deployment, or Production data changed by this document.

Branch: `feat/practice-bank-gap-fill-proposal`  
Base: `feat/practice-bank-reserve-status-staging`  
Blueprint: `kpor-gpa3-100-v1`  
Practice Set: `kpor-practice-blueprint-100-v1`

## 1. Reconciliation

The Practice Bank API in PR #44 selects only rows from `practice_questions` with an approved mapping, `quality_status IN ('ready','corrected')`, active status, and `selection_status='available'`. It does not select from the legacy `questions` table. The current practice bank has 43 eligible questions: 23 ADD + 20 GAP.

The remaining 57 slots can be filled with:
- 27 candidates copied from the legacy bank after final content/legal/duplicate review.
- 30 newly drafted questions in this proposal.

This split is deliberate: re-use distinct legacy questions where suitable; do not recreate items already represented in the practice bank.

## 2. Legacy candidates for review (27)

These are existing rows in `questions` with approved legacy Blueprint mappings. They are candidates for copying into the separate practice bank, not yet approved for that new use. Preserve source provenance using a stable reference such as `LEGACY-990077`; do not assign a fictitious exam year to the practice-bank copy.

| Topic | Legacy question IDs | Count | Review note |
|---|---:|---:|---|
| kpor-t02 คณิตศาสตร์ทั่วไป | 990077 | 1 | Recalculate area equation and answer; distinct from current ADD items. |
| kpor-t05 อุปมาอุปไมย | 990081, 990083, 990114 | 3 | Recheck relation uniqueness; 990083 has a recorded correction. |
| kpor-t09 บทความสั้น | 990020, 990032 | 2 | Confirm short-text classification and ensure passage is stored as passage, not embedded only in stem. |
| kpor-t12 คำศัพท์และสำนวน | 990054, 990057, 990060 | 3 | Basic vocabulary; distinct from ADD-035 and ADD-040. |
| kpor-t15 พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน | 990088, 990090, 990117, 990141 | 4 | Verify current wording/sections and avoid overlap with ADD-022/023. |
| kpor-t16 พ.ร.ฎ.บริหารบ้านเมืองที่ดี | 990086, 990096, 990121, 990123, 990124 | 5 | Revalidate each provision against the current consolidated decree before use. |
| kpor-t17 พ.ร.บ.วิธีปฏิบัติราชการทางปกครอง | 990093, 990126, 990133, 990134, 990138 | 5 | Revalidate current sections and the 7-day written-confirmation item; check the administrative-enforcement item carefully. |
| kpor-t18 พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่ | 990094, 990136 | 2 | Check against sections 8–9 and current amendments. |
| kpor-t19 พ.ร.บ.มาตรฐานทางจริยธรรม | 990131, 990132 | 2 | Check against section 5 and the current ethical standards framework. |
| **Total** |  | **27** | No copying/import until the review disposition is recorded. |

## 3. New question drafts (30)

All questions below are original drafts for academic review. Answer indices are zero-based. No row is marked ready or imported by this document.

### kpor-t04 — ตาราง (5 questions)

**GAP-NEW-001**  
ตารางจำนวนผู้มาติดต่อศูนย์บริการ (คน)

| ศูนย์ | มกราคม | กุมภาพันธ์ | มีนาคม |
|---|---:|---:|---:|
| A | 120 | 150 | 180 |
| B | 100 | 125 | 150 |
| C | 90 | 120 | 150 |
| D | 110 | 130 | 140 |

ในเดือนมีนาคมมีผู้มาติดต่อรวมทุกศูนย์กี่คน  
Choices: 590 คน / 600 คน / 620 คน / 640 คน  
Answer: 2 (620 คน)  
Explanation: 180 + 150 + 150 + 140 = 620 คน  
Difficulty: easy

**GAP-NEW-002**  
จากตารางเดียวกัน ศูนย์ใดมีจำนวนผู้มาติดต่อในเดือนมกราคมน้อยที่สุด  
Choices: ศูนย์ A / ศูนย์ B / ศูนย์ C / ศูนย์ D  
Answer: 2 (ศูนย์ C)  
Explanation: จำนวนเดือนมกราคมคือ 120, 100, 90 และ 110 ตามลำดับ ค่าน้อยที่สุดคือ 90  
Difficulty: easy

**GAP-NEW-003**  
จากตารางเดียวกัน ศูนย์ A มีจำนวนผู้มาติดต่อเพิ่มขึ้นจากเดือนมกราคมถึงเดือนมีนาคมคิดเป็นร้อยละเท่าใด  
Choices: 25% / 40% / 50% / 60%  
Answer: 2 (50%)  
Explanation: เพิ่มขึ้น 180 - 120 = 60 คน; 60 ÷ 120 × 100 = 50%  
Difficulty: medium

**GAP-NEW-004**  
จากตารางเดียวกัน ศูนย์ D มีผู้มาติดต่อรวมสามเดือนกี่คน  
Choices: 360 คน / 370 คน / 380 คน / 390 คน  
Answer: 2 (380 คน)  
Explanation: 110 + 130 + 140 = 380 คน  
Difficulty: easy

**GAP-NEW-005**  
จากตารางเดียวกัน จำนวนผู้มาติดต่อของศูนย์ B ในเดือนมีนาคมมากกว่าเดือนมกราคมกี่คน  
Choices: 40 คน / 45 คน / 50 คน / 55 คน  
Answer: 2 (50 คน)  
Explanation: 150 - 100 = 50 คน  
Difficulty: easy

### kpor-t07 — เงื่อนไขภาษา (5 questions)

**GAP-NEW-006**  
กำหนดให้ A ต้องทำงานก่อน B, C ต้องทำหลัง B และ D ต้องทำก่อน A หากเรียงงานทั้งสี่ตามเงื่อนไข ข้อใดเป็นลำดับที่ถูกต้อง  
Choices: A-D-B-C / D-A-B-C / D-B-A-C / B-D-A-C  
Answer: 1 (D-A-B-C)  
Explanation: D ต้องก่อน A, A ต้องก่อน B และ B ต้องก่อน C จึงได้ D-A-B-C  
Difficulty: medium

**GAP-NEW-007**  
บุคคล 4 คน P, Q, R และ S เข้าแถว โดย Q อยู่ก่อน R, S อยู่หลัง R และ P อยู่หลัง S ใครอยู่ท้ายแถว  
Choices: P / Q / R / S  
Answer: 0 (P)  
Explanation: เงื่อนไขบังคับลำดับ Q-R-S-P ดังนั้น P อยู่ท้ายแถว  
Difficulty: medium

**GAP-NEW-008**  
หน่วยงานกำหนดตารางงาน 5 วัน วันละหนึ่งงาน ได้แก่ M, N, O, P และ Q โดย O อยู่วันพุธ, M ต้องก่อน O, N ต้องอยู่ถัดจาก M ทันที, P อยู่วันศุกร์ และ Q ไม่อยู่วันจันทร์ งานใดอยู่วันพฤหัสบดี  
Choices: M / N / O / Q  
Answer: 3 (Q)  
Explanation: เมื่อ O อยู่วันพุธและ N อยู่ถัดจาก M ทันทีโดย M ต้องก่อน O จึงได้ M วันจันทร์, N วันอังคาร, O วันพุธ; P วันศุกร์ เหลือ Q วันพฤหัสบดี  
Difficulty: medium

**GAP-NEW-009**  
ผลการประเมินของ A สูงกว่า B, C สูงกว่า A และ D ต่ำกว่า B ใครได้ผลประเมินสูงที่สุด  
Choices: A / B / C / D  
Answer: 2 (C)  
Explanation: ลำดับที่ทราบคือ C > A > B > D ดังนั้น C สูงที่สุด  
Difficulty: easy

**GAP-NEW-010**  
เจ้าหน้าที่ทุกคนที่ได้รับมอบหมายให้ตรวจเอกสารต้องผ่านการอบรมก่อน มีเจ้าหน้าที่ฝ่ายทะเบียนบางคนได้รับมอบหมายให้ตรวจเอกสาร ข้อใดสรุปได้แน่นอน  
Choices: เจ้าหน้าที่ฝ่ายทะเบียนทุกคนผ่านการอบรม / เจ้าหน้าที่ฝ่ายทะเบียนบางคนผ่านการอบรม / ไม่มีเจ้าหน้าที่ฝ่ายทะเบียนผ่านการอบรม / ผู้ผ่านการอบรมทุกคนได้รับมอบหมายให้ตรวจเอกสาร  
Answer: 1 (เจ้าหน้าที่ฝ่ายทะเบียนบางคนผ่านการอบรม)  
Explanation: เจ้าหน้าที่ฝ่ายทะเบียนกลุ่มที่ได้รับมอบหมายให้ตรวจเอกสารย่อมอยู่ในกลุ่มที่ต้องผ่านการอบรม จึงสรุปได้ว่ามีบางคนผ่านการอบรม  
Difficulty: medium

### kpor-t08 — ประโยคสนทนาภาษาไทย (5 questions)

**GAP-NEW-011**  
ประชาชน: “ผมต้องการยื่นคำร้องขอหนังสือรับรอง แต่ยังไม่ทราบว่าหน่วยงานใดรับผิดชอบครับ”  
เจ้าหน้าที่ควรตอบอย่างไรจึงเหมาะสมที่สุด  
Choices: “กรุณาติดต่อฝ่ายการเงินเพื่อสอบถามอัตราค่าธรรมเนียมก่อนครับ” / “ขอทราบประเภทหนังสือรับรองก่อนครับ ผมจะตรวจสอบหน่วยงานผู้รับผิดชอบและจุดรับคำร้องให้ครับ” / “สามารถยื่นคำร้องที่ฝ่ายสารบรรณได้ทุกประเภท โดยไม่ต้องตรวจสอบหน่วยงานผู้รับผิดชอบครับ” / “กรุณาติดต่อหน่วยงานที่ออกหนังสือรับรองโดยตรง แม้ยังไม่ทราบว่าหน่วยงานใดรับผิดชอบครับ”  
Answer: 1  
Explanation: เมื่อยังไม่ทราบประเภทหนังสือรับรองและหน่วยงานเจ้าของเรื่อง เจ้าหน้าที่ควรสอบถามข้อมูลที่จำเป็นและตรวจสอบช่องทางรับคำร้องก่อนแนะนำ ไม่ควรส่งต่อโดยคาดเดา  
Difficulty: easy

**GAP-NEW-012**  
เพื่อนร่วมงาน: “ขอโทษครับ ผมอาจส่งรายงานช้ากว่ากำหนดเล็กน้อย”  
ควรตอบอย่างไรเพื่อแก้ปัญหาและรักษาความร่วมมือ  
Choices: “ขอบคุณที่แจ้งครับ ขอทราบเวลาที่คาดว่าจะส่งได้ และมีส่วนใดที่ต้องประสานงานเพื่อให้งานเสร็จตามแผนหรือไม่” / “กรุณาส่งรายงานฉบับสมบูรณ์ตามกำหนดเดิม หากมีอุปสรรคให้แจ้งหัวหน้างานตามขั้นตอน” / “หากส่งไม่ทัน ให้ส่งเฉพาะส่วนที่เสร็จแล้วโดยไม่ต้องแจ้งกำหนดส่งส่วนที่เหลือ” / “ขอให้เลื่อนกำหนดส่งไปก่อน แล้วค่อยแจ้งวันที่สะดวกภายหลัง”  
Answer: 0  
Explanation: รับทราบข้อมูลและขอเวลาที่ชัดเจนเพื่อวางแผนร่วมกัน โดยไม่กล่าวโทษ  
Difficulty: easy

**GAP-NEW-013**  
ผู้มาติดต่อ: “ผมเตรียมเอกสารมาไม่ครบ จะดำเนินการต่อได้หรือไม่ครับ”  
เจ้าหน้าที่ควรตอบอย่างไร  
Choices: “ยื่นคำร้องไว้ก่อน แล้วรอให้หน่วยงานแจ้งภายหลังว่าต้องส่งเอกสารใดเพิ่ม” / “ตรวจรายการเอกสารที่ขาดจากแบบตรวจสอบ และสอบถามเจ้าหน้าที่ว่าสามารถส่งเพิ่มเติมภายหลังได้หรือไม่” / “ใช้เอกสารประเภทใกล้เคียงแทนไปก่อน แล้วค่อยเปลี่ยนเมื่อมีการทักท้วง” / “กลับไปจัดเตรียมเอกสารทั้งหมดใหม่ โดยไม่ต้องตรวจสอบว่าขาดรายการใด”  
Answer: 1  
Explanation: ชี้แจงรายการที่ขาดและเปิดโอกาสให้สอบถามตามขั้นตอน  
Difficulty: easy

**GAP-NEW-014**  
ผู้รับบริการ: “ผมไม่เข้าใจขั้นตอนในแบบฟอร์มข้อ 3 ครับ”  
คำตอบใดเหมาะสมที่สุด  
Choices: “ลองอ่านคำแนะนำท้ายแบบฟอร์มก่อน หากยังมีข้อสงสัยค่อยสอบถามเพิ่มเติม” / “ผมอธิบายขั้นตอนข้อ 3 พร้อมยกตัวอย่างให้ครับ แล้วสอบถามว่าต้องการให้ชี้แจงส่วนใดเพิ่มเติมหรือไม่” / “สอบถามผู้ยื่นคำร้องรายอื่นเพื่อใช้วิธีกรอกแบบเดียวกัน” / “เว้นข้อ 3 ไว้ก่อน แล้วส่งแบบฟอร์มโดยไม่ต้องแจ้งเจ้าหน้าที่”  
Answer: 1  
Explanation: ให้คำอธิบายอย่างสุภาพและตรวจสอบความเข้าใจของผู้รับบริการ  
Difficulty: easy

**GAP-NEW-015**  
หัวหน้างาน: “ช่วยจัดทำสรุปผลการประชุมให้ด้วย” แต่ไม่ได้กำหนดเวลาส่ง  
ควรตอบอย่างไร  
Choices: “รับทราบครับ ผมจะเริ่มจากบันทึกการประชุมเดิม แล้วส่งเมื่อจัดทำเสร็จ” / “ขอทราบกำหนดส่ง รูปแบบ และประเด็นสำคัญที่ต้องการให้เน้น เพื่อจัดทำสรุปให้ตรงตามความประสงค์ครับ” / “ผมจะกำหนดวันส่งเองและใช้รูปแบบรายงานมาตรฐานโดยไม่ต้องหารือเพิ่มเติม” / “ขอให้เลขานุการประชุมจัดทำร่างทั้งหมดก่อน แล้วผมจะตรวจทานเฉพาะส่วนที่เกี่ยวข้อง”  
Answer: 1  
Explanation: สอบถามกำหนดเวลาและรูปแบบงานให้ชัดเจนก่อนดำเนินการ  
Difficulty: easy

### kpor-t09 — บทความสั้น (3 new questions)

**GAP-NEW-016**  
Passage: “เทศบาลเปิดจุดรับคืนวัสดุรีไซเคิลทุกวันเสาร์ ประชาชนสามารถนำกระดาษ พลาสติก และกระป๋องที่คัดแยกแล้วมาส่งได้ วัสดุที่รวบรวมจะถูกส่งต่อให้ผู้รับซื้อที่ผ่านการคัดเลือก รายได้หลังหักค่าใช้จ่ายนำเข้ากองทุนกิจกรรมสิ่งแวดล้อมของชุมชน”  
จุดประสงค์หลักของข้อความคืออะไร  
Choices: แจ้งการปิดตลาดทุกวันเสาร์ / ประชาสัมพันธ์จุดรับคืนวัสดุรีไซเคิลและการนำรายได้ไปใช้ / เชิญชวนให้ซื้อวัสดุใหม่ / แจ้งเพิ่มค่าธรรมเนียมขยะ  
Answer: 1  
Explanation: ข้อความกล่าวถึงวัน เวลา ประเภทวัสดุ และการใช้รายได้จากจุดรับคืนวัสดุ  
Difficulty: easy

**GAP-NEW-017**  
จากข้อความ GAP-NEW-016 วัสดุที่นำมาส่งควรมีลักษณะอย่างไร  
Choices: คละรวมกันทั้งหมด / ยังมีเศษอาหารติดอยู่ / คัดแยกประเภทแล้ว / ต้องเป็นวัสดุใหม่เท่านั้น  
Answer: 2  
Explanation: ข้อความระบุว่าประชาชนต้องนำวัสดุที่คัดแยกแล้วมาส่ง  
Difficulty: easy

**GAP-NEW-018**  
จากข้อความ GAP-NEW-016 รายได้หลังหักค่าใช้จ่ายนำไปใช้เพื่ออะไร  
Choices: จ่ายเงินปันผลแก่ผู้รับซื้อ / สนับสนุนกิจกรรมสิ่งแวดล้อมของชุมชน / ซื้ออุปกรณ์สำนักงานของเทศบาลเท่านั้น / จัดงานกีฬา  
Answer: 1  
Explanation: ระบุชัดว่ารายได้หลังหักค่าใช้จ่ายเข้ากองทุนกิจกรรมสิ่งแวดล้อมของชุมชน  
Difficulty: easy

### kpor-t10 — บทความยาว (5 questions)

**Passage A — GAP-NEW-PASSAGE-001**  
“หน่วยงานแห่งหนึ่งเริ่มโครงการปรับปรุงการให้บริการประชาชน โดยสำรวจปัญหาที่ผู้มาติดต่อพบก่อนกำหนดแนวทางแก้ไข ผลสำรวจพบว่าประชาชนจำนวนมากต้องเดินทางมาหลายครั้งเพราะไม่ทราบรายการเอกสารที่ต้องใช้ หน่วยงานจึงจัดทำรายการเอกสารแยกตามประเภทคำขอ เผยแพร่ผ่านเว็บไซต์และติดประกาศ ณ จุดบริการ พร้อมจัดเจ้าหน้าที่ให้คำแนะนำเบื้องต้นในช่วงเวลาที่มีผู้มาติดต่อจำนวนมาก หลังดำเนินโครงการสามเดือน หน่วยงานเปรียบเทียบจำนวนการมาติดต่อซ้ำและรวบรวมข้อเสนอแนะจากประชาชน พบว่าการมาติดต่อซ้ำลดลง แต่ยังมีผู้ใช้บริการบางกลุ่มที่ไม่สะดวกเข้าถึงข้อมูลออนไลน์ หน่วยงานจึงวางแผนเพิ่มช่องทางสอบถามทางโทรศัพท์และจัดทำเอกสารตัวอย่างให้ดู ณ จุดบริการ โดยกำหนดให้มีการประเมินผลต่อเนื่องทุกไตรมาส”

**GAP-NEW-019**  
เหตุใดหน่วยงานจึงเริ่มจากการสำรวจปัญหาของผู้มาติดต่อ  
Choices: เพื่อเพิ่มจำนวนเอกสาร / เพื่อกำหนดแนวทางแก้ไขจากปัญหาที่เกิดขึ้นจริง / เพื่อยกเลิกบริการเดิมทั้งหมด / เพื่อจำกัดจำนวนผู้มาติดต่อ  
Answer: 1  
Explanation: ผลสำรวจช่วยให้หน่วยงานทราบสาเหตุของการมาติดต่อซ้ำและออกแบบมาตรการให้ตรงปัญหา  
Difficulty: medium

**GAP-NEW-020**  
มาตรการใดเป็นการแก้ปัญหาที่ประชาชนไม่ทราบรายการเอกสาร  
Choices: เพิ่มวันหยุดของหน่วยงาน / จัดทำรายการเอกสารแยกตามประเภทคำขอและเผยแพร่ / ลดเวลารับคำร้องโดยไม่แจ้งขั้นตอน / ให้ประชาชนสอบถามกันเอง  
Answer: 1  
Explanation: รายการเอกสารที่แยกตามประเภทคำขอช่วยให้เตรียมเอกสารได้ถูกต้องก่อนเดินทาง  
Difficulty: medium

**GAP-NEW-021**  
เหตุใดหน่วยงานจึงเพิ่มช่องทางโทรศัพท์และเอกสารตัวอย่าง ณ จุดบริการ  
Choices: เพราะต้องการยกเลิกเว็บไซต์ / เพราะประชาชนบางกลุ่มเข้าถึงข้อมูลออนไลน์ไม่สะดวก / เพราะผลประเมินพบว่าการมาติดต่อซ้ำเพิ่มขึ้น / เพราะไม่ต้องการรับข้อเสนอแนะ  
Answer: 1  
Explanation: เป็นการเพิ่มช่องทางให้ประชาชนที่ไม่สะดวกใช้อินเทอร์เน็ตเข้าถึงข้อมูลได้  
Difficulty: medium

**Passage B — GAP-NEW-PASSAGE-002**  
“สำนักงานแห่งหนึ่งกำหนดมาตรการประหยัดพลังงานหลังพบว่าค่าไฟฟ้าเพิ่มขึ้นต่อเนื่อง มาตรการประกอบด้วยการตรวจสอบเครื่องปรับอากาศตามรอบบำรุงรักษา การตั้งอุณหภูมิในช่วงที่เหมาะสม การปิดไฟและอุปกรณ์เมื่อไม่ใช้งาน และการใช้แสงธรรมชาติในพื้นที่ที่ทำได้ สำนักงานไม่ได้กำหนดให้ลดการใช้พลังงานโดยกระทบต่อความปลอดภัยหรือการให้บริการ แต่ให้แต่ละฝ่ายบันทึกการใช้พลังงานรายเดือนและรายงานปัญหาที่พบ หลังครบหกเดือน คณะทำงานจะเปรียบเทียบข้อมูลก่อนและหลังดำเนินมาตรการ พร้อมรับฟังข้อเสนอแนะจากเจ้าหน้าที่ เพื่อปรับแนวทางให้เหมาะกับลักษณะงานของแต่ละฝ่าย”

**GAP-NEW-022**  
ข้อใดสะท้อนหลักการสำคัญของมาตรการประหยัดพลังงานในข้อความ  
Choices: ลดพลังงานโดยไม่คำนึงถึงผลกระทบ / ปรับการใช้พลังงานอย่างมีข้อมูลและไม่กระทบความปลอดภัยหรือบริการ / ให้ทุกฝ่ายใช้พลังงานเท่ากันทุกกรณี / งดบันทึกข้อมูลเพื่อประหยัดเวลา  
Answer: 1  
Explanation: ข้อความเน้นการประหยัดอย่างเหมาะสม มีการบันทึกและประเมินผล โดยไม่ลดทอนความปลอดภัยหรือบริการ  
Difficulty: medium

**GAP-NEW-023**  
สำนักงานจะใช้ข้อมูลใดประเมินผลหลังครบหกเดือน  
Choices: จำนวนผู้มาติดต่อเพียงอย่างเดียว / ข้อมูลการใช้พลังงานก่อนและหลัง พร้อมข้อเสนอแนะของเจ้าหน้าที่ / จำนวนวันลาของเจ้าหน้าที่ / ราคาวัสดุสำนักงาน  
Answer: 1  
Explanation: ระบุให้เปรียบเทียบข้อมูลการใช้พลังงานและรับฟังข้อเสนอแนะ  
Difficulty: easy

### kpor-t11 — ประโยคสนทนาภาษาอังกฤษ (5 questions)

**GAP-NEW-024**  
A: “Excuse me, how can I get to the meeting room?”  
B: “______”  
Choices: “The meeting is scheduled for tomorrow morning, so you may come back then.” / “Take the elevator to the second floor; the meeting room is opposite the reception area.” / “The organizer is still confirming the list of attendees.” / “Please check the calendar invitation for the meeting time.”  
Answer: 1  
Explanation: The response gives clear directions to the meeting room.  
Difficulty: easy

**GAP-NEW-025**  
A: “I'm sorry, I didn't catch what you said.”  
B: “______”  
Choices: “Certainly. I was explaining the updated filing procedure; I can repeat it more slowly.” / “The procedure is available in the staff handbook; please refer to that section.” / “Let's discuss the next item first and return to this point if time allows.” / “I can send you the meeting agenda, which lists the topics we will cover.”  
Answer: 0  
Explanation: This is a polite request to repeat the information.  
Difficulty: easy

**GAP-NEW-026**  
A: “Would you be available for a meeting at 10 a.m.?”  
B: “I'm busy then. ______”  
Choices: “Would 2 p.m. work instead? I am available then.” / “I can send the documents before the meeting, even if I cannot attend.” / “Could we keep 10 a.m. and ask another colleague to attend on my behalf?” / “Let's postpone the meeting until next week without checking your schedule.”  
Answer: 0  
Explanation: The speaker politely proposes an alternative time.  
Difficulty: easy

**GAP-NEW-027**  
A: “These files look heavy. Do you need any help?”  
B: “______”  
Which response accepts the offer and asks for one specific task?  
Choices: “Thanks. Could you carry the folder on the left while I take these?” / “No, thank you. I can manage them on my own.” / “The files are stored in the cabinet near the door.” / “I will finish sorting the list before moving the files.”  
Answer: 0  
Explanation: Choice 0 clearly accepts the offer and asks the speaker to carry a specific folder. The other choices decline help, provide unrelated information, or describe a separate action without accepting the offer.  
Difficulty: easy

**GAP-NEW-028**  
A: “Good morning. May I speak to Ms. Lee?”  
B: “She's away from her desk at the moment.”  
Which response best offers to take a message?  
Choices: “Would you like to leave a message for her?” / “You may call back later when she is available.” / “I can check her calendar and tell you when she is expected back.” / “Please contact her by email if your matter is not urgent.”  
Answer: 0  
Explanation: The question instruction is now separate from B's spoken dialogue. Choice 0 directly offers to take a message; the other choices offer different forms of assistance.  
Difficulty: easy

### kpor-t19 — มาตรฐานทางจริยธรรม (1 new question)

**GAP-NEW-029**  
เจ้าหน้าที่ได้รับมอบหมายให้พิจารณาคำขอจากประชาชนสองรายที่มีคุณสมบัติและข้อเท็จจริงเหมือนกัน เจ้าหน้าที่ควรปฏิบัติอย่างไรให้สอดคล้องกับมาตรฐานทางจริยธรรม  
Choices: ให้สิทธิแก่ผู้ที่รู้จักเป็นการส่วนตัว / พิจารณาตามหลักเกณฑ์เดียวกันโดยไม่เลือกปฏิบัติ / เร่งรัดเฉพาะผู้ที่ให้ประโยชน์แก่ตน / ปฏิเสธทั้งสองคำขอโดยไม่ตรวจสอบ  
Answer: 1  
Explanation: การปฏิบัติหน้าที่ต้องเป็นธรรมและไม่เลือกปฏิบัติโดยไม่เป็นธรรม ทั้งนี้ต้องตรวจถ้อยคำและการอ้างอิงมาตรฐานทางจริยธรรมฉบับที่ใช้บังคับก่อนอนุมัติ  
Difficulty: medium  
Legal review: verify against the Ethical Standards Act B.E. 2562, section 5 and applicable agency code.

### kpor-t20 — ประมวลกฎหมายอาญา (ความผิดต่อตำแหน่งหน้าที่) (1 new question)

**GAP-NEW-030**  
ข้อใดกล่าวได้ถูกต้องที่สุดเกี่ยวกับการพิจารณาความผิดตามประมวลกฎหมายอาญา มาตรา 157  
Choices: ความผิดพลาดในการทำงานทุกกรณีเป็นความผิดตามมาตรานี้ทันที / ต้องพิจารณาการปฏิบัติหรือละเว้นหน้าที่โดยมิชอบเพื่อให้เกิดความเสียหาย หรือการปฏิบัติหรือละเว้นโดยทุจริตตามองค์ประกอบกฎหมาย / ใช้กับประชาชนทั่วไปทุกคนโดยไม่จำกัดสถานะ / ไม่จำเป็นต้องพิจารณาหน้าที่ของผู้กระทำ  
Answer: 1  
Explanation: ต้องพิจารณาสถานะเจ้าพนักงาน หน้าที่ และลักษณะการกระทำตามองค์ประกอบของมาตรา 157 ไม่ใช่ถือว่าความผิดพลาดทุกกรณีเป็นความผิดอาญา  
Difficulty: medium  
Legal review: verify the current consolidated Penal Code text and ensure the stem does not overstate the elements.

## 4. Provisional target reconciliation (not an approved import count)

| Topic | Existing eligible | Legacy candidates | New drafts | Target |
|---|---:|---:|---:|---:|
| kpor-t01 | 5 | 0 | 0 | 5 |
| kpor-t02 | 3 | 1 | 0 | 4 |
| kpor-t03 | 1 | 0 | 0 | 1 |
| kpor-t04 | 0 | 0 | 5 | 5 |
| kpor-t05 | 2 | 3 | 0 | 5 |
| kpor-t06 | 10 | 0 | 0 | 10 |
| kpor-t07 | 0 | 0 | 5 | 5 |
| kpor-t08 | 0 | 0 | 5 | 5 |
| kpor-t09 | 0 | 2 | 3 | 5 |
| kpor-t10 | 0 | 0 | 5 | 5 |
| kpor-t11 | 0 | 0 | 5 | 5 |
| kpor-t12 | 2 | 3 | 0 | 5 |
| kpor-t13 | 5 | 0 | 0 | 5 |
| kpor-t14 | 10 | 0 | 0 | 10 |
| kpor-t15 | 2 | 4 | 0 | 6 |
| kpor-t16 | 1 | 5 | 0 | 6 |
| kpor-t17 | 1 | 5 | 0 | 6 |
| kpor-t18 | 0 | 1 | 1 (GAP-NEW-031 draft) | 2 |
| kpor-t19 | 0 | 2 | 1 | 3 |
| kpor-t20 | 1 | 0 | 1 (GAP-NEW-032 draft; NEW-030 excluded) | 2 |
| **Total** | **43** | **26** | **31** | **100** |

**Count caveat:** this table is the original planning model, not a verified final manifest. `GAP-NEW-030` is excluded as a duplicate of `ADD-027`, and legacy candidate `990094` is excluded as a duplicate of active legacy question `990137`. Since `990137` has no approved legacy Blueprint mapping, it cannot currently replace `990094` under the API's selection rules. Until distinct replacements for both excluded items are drafted/reviewed or an eligible mapped alternative is separately approved, the total pool can contain at most 98 distinct questions (43 existing + up to 26 remaining legacy candidates + up to 29 remaining new drafts), even if every other candidate passes. Legal holds and remaining duplicate checks may reduce the usable count further. Do not treat the 100-question total below as approved or available.

## 5. Required gates before Staging import

1. Recalculate every legacy candidate answer and review duplicates against all 52 current practice rows and the rest of the legacy bank.
2. Verify every law question against the latest consolidated official legal text; do not accept a legacy `approved` mapping as proof that its legal content is current.
3. Review all 30 new drafts for one unambiguous answer, distractor quality, Thai/English language accuracy, and correct passage association.
4. Store long passages once per passage group and associate the corresponding questions; do not repeat or fragment a shared passage.
5. Produce a final manifest with source references, target topic, answer index, explanation, difficulty, duplicate-check result, legal reference, and review status.
6. Request separate approval before any D1 import or mapping write.
7. Keep Blueprint and Practice Set in `draft`; keep Feature Flag disabled until the deployed-Staging end-to-end tests pass.
8. No merge, production change, or deployment is included in this proposal.


## 6. Review pass 1 — 2026-12-26 (read-only)

This review was performed against the 27 source rows and their legacy mappings in Staging D1, the 52 current `practice_questions` rows, the question-import editorial notes, and the complete 30-question draft in this proposal. No database records were inserted or changed.

### 6.1 Legacy candidate dispositions

**20 pass content/answer review**

- Mathematics and analogy: `990077`, `990081`, `990083`, `990114`.
- Short reading and vocabulary: `990020`, `990032`, `990054`, `990057`, `990060`.
- Good Governance Decree: `990086`, `990096`, `990121`, `990123`, `990124`.
- Administrative Procedure Act: `990093`, `990126`, `990133`, `990138`.
- Tort Liability Act: `990094`, `990136`.

Key checks:
- `990083` is already corrected in the source bank from the mismatched pair “อ่อน : เหลว” to “อ่อน : แข็ง”; its current answer and explanation agree.
- `990086` matches section 21 (15-day no-objection period); `990096` matches section 22 (social benefits/harms not measurable in money); `990121` matches section 27 (delegation of decision-making); `990123` matches section 16 when the five-year plan in paragraph one and annual action plan in paragraph two are read together; `990124` matches section 8 (public consultation or explanation where a task affects the public).
- `990093` matches the statutory definition of a dispute-resolution committee; `990126` is outside the Act's scope where it concerns criminal justice; `990133` matches the right to bring a lawyer or adviser; `990138` matches section 63/1, which generally excludes administrative enforcement between state agencies unless another law provides otherwise.
- `990094` matches the one-year period in section 9 after compensation is paid; `990136` matches section 8's intentional or gross-negligence threshold.

**1 requires correction before acceptance**

- `990134`: corrected proposal wording: “เมื่อเจ้าหน้าที่มีคำสั่งทางปกครองด้วยวาจา ผู้รับคำสั่งประสงค์ให้ยืนยันคำสั่งเป็นหนังสือ หากมีเหตุอันสมควร ต้องร้องขอภายในระยะเวลาใดนับแต่วันที่เจ้าหน้าที่มีคำสั่ง” Answer: 7 วัน. Explanation: ตามมาตรา 35 ผู้รับคำสั่งอาจร้องขอให้ยืนยันเป็นหนังสือได้เมื่อมีเหตุอันสมควร ภายใน 7 วันนับแต่วันที่เจ้าหน้าที่มีคำสั่ง; เมื่อร้องขอตามเงื่อนไข เจ้าหน้าที่ผู้ให้คำสั่งต้องยืนยันคำสั่งเป็นหนังสือ. The corrected wording is a proposal pending source-row comparison and final legal sign-off; do not import the original wording.

**6 remain on hold for legal-source verification**

- `990088`, `990090`, `990117`, `990141`: State Administration Act questions. The current official consolidated text and exact statutory provisions for each item were not all verified in this pass.
- `990131`, `990132`: Ethical Standards Act questions. The official law record was located, but the available PDF is image-based; the precise statutory wording and item-level references still need manual confirmation.

The 27 legacy candidates were compared with the 52 current Practice Bank rows. No direct duplicate was identified in that comparison. This is not a substitute for the required final duplicate scan across the entire legacy bank.

### 6.2 New draft dispositions

**18 pass answer/logic and passage-evidence review**

- `GAP-NEW-001`–`GAP-NEW-010`: calculations and ordering/logic conditions checked; each has one supported answer.
- `GAP-NEW-016`–`GAP-NEW-023`: answers are supported by their passages and the proposed passage associations are coherent.

Keep shared content grouped during import:
- `GAP-NEW-001`–`GAP-NEW-005`: one shared table.
- `GAP-NEW-016`–`GAP-NEW-018`: the recycling passage currently embedded in `GAP-NEW-016`; assign one shared passage-group record in the final manifest (do not reuse the unrelated rainwater passage ID).
- `GAP-NEW-019`–`GAP-NEW-021`: `GAP-NEW-PASSAGE-001).
- `GAP-NEW-022`–`GAP-NEW-023`: `GAP-NEW-PASSAGE-002).

**10 distractor revisions applied in review pass 2**

- `GAP-NEW-011`–`GAP-NEW-015`: replaced implausible distractors with contextually plausible, polite administrative responses. The intended best answer remains uniquely keyed; conduct a final Thai-language editorial pass before import.
- `GAP-NEW-024`–`GAP-NEW-028`: replaced nonsensical distractors with grammatical, workplace-appropriate alternatives. For `GAP-NEW-028`, the prompt now explicitly asks which response offers to take a message, reducing ambiguity. The intended answer indices are unchanged; conduct a final English-language editorial pass before import.

**2 remain on hold**

- `GAP-NEW-029`: keep pending until the exact Ethical Standards Act provision and the explanation's legal claim are verified.
- `GAP-NEW-030`: duplicate in substance of existing `ADD-027` on Penal Code section 157. Replace with a genuinely different learning objective or remove it; do not count it as a distinct question.

No exact duplicate was identified among the other new drafts and the 52 current Practice Bank rows in this pass. The final manifest must still include a complete duplicate-check result.

### 6.3 Reconciled status after this review pass

| Group | Pass | Correction/revision required | Hold | Total |
|---|---:|---:|---:|---:|
| Legacy candidates | 20 | 1 | 6 | 27 |
| New drafts | 18 | 10 | 2 | 30 |
| **GAP-057 total** | **38** | **11** | **8** | **57** |

The 38 passing candidates are review outcomes only; they have not been copied, imported, mapped, or activated. The 11 revision items and 8 hold items must be resolved before a final Import Manifest can claim 57 approved additions.

### 6.4 Official legal references consulted

- Office of the Council of State, Good Governance Decree B.E. 2546 and its official law record: https://www.ocs.go.th/searchlaw/law-index/item/18446
- Office of the Council of State, consolidated Administrative Procedure Act compilation (February 2024), including sections 4(8), 5, 23, 35 and 63/1: https://www.ocs.go.th/ocs_website/file/reader/MDcyMDQ1MDZjMDNhMDRjMDQ4MDY5MDNlMDZmMDQwMDVhMDNkMDdlMDM2MDU1MDM1MDUzMDZjMDU0
- Office of the Council of State, consolidated Tort Liability Act compilation (February 2024), including sections 8 and 9: https://www.ocs.go.th/ocs_website/file/reader/MDM4MDdlMDQ5MDZjMDdhMDdkMDRjMDY5MDRiMDZiMDU0MDY4MDNkMDdlMDRiMDU2MDM1MDUzMDZjMDU0
- Office of the Council of State, Ethical Standards Act B.E. 2562 law record: https://www.ocs.go.th/searchlaw/law-index/item/569

### 6.5 Gate status

- Staging D1: read-only review only; no rows or mappings changed.
- Blueprint `kpor-gpa3-100-v1`: remains `draft`.
- Practice Set `kpor-practice-blueprint-100-v1`: remains `draft`.
- Feature Flag: remains disabled.
- PRs: no PR created, merged, or deployed by this review.
- Production: unchanged.


## 7. Review pass 2 — 2026-12-27 (document-only)

This pass revises the proposal text only. No database read/write, question copy, mapping update, import, feature-flag change, PR creation, merge, or deployment was performed in this pass.

### 7.1 Communication distractors revised

The choices for `GAP-NEW-011`–`GAP-NEW-015` and `GAP-NEW-024`–`GAP-NEW-028` were rewritten to use grammatical, context-relevant alternatives rather than obviously incorrect or nonsensical options. The intended answer indices remain unchanged. The English telephone item `GAP-NEW-028` was narrowed to explicitly test offering to take a message. These ten items are **revised drafts**, not yet marked ready; a final editorial check and duplicate scan remain required.

### 7.2 Legacy item 990134 correction

The proposal now explicitly includes the “มีเหตุอันสมควร” condition and the seven-day period counted from the date the official gives the oral order. The Office of the Council of State's explanatory material states that a recipient may request written confirmation with reasonable cause within seven days from the date of the oral order (Administrative Procedure Act, section 35). The revised text is therefore aligned with the official explanation, subject to final comparison with the source row and legal sign-off. [Official Council of State explanation](https://www.ocs.go.th/ocs_website/file/reader/MDM4MDdlMDQ5MDZjMDdhMDdkMDRjMDY5MDM2MDZiMDYzMDY2MDNkMDdlMDRiMDU0MDMzMDUzMDZjMDU0#page=26).

### 7.3 Legal-source gate remains open

- `990088`, `990090`, `990117`, `990141`: remain on hold. This pass did not obtain the full source stems/options and a provision-by-provision comparison against an authoritative current consolidated State Administration Act text. The Office of the Council of State search portal is the authoritative discovery source, but a search-result mention is not sufficient to approve these four items.
- `990131`, `990132`, and `GAP-NEW-029`: remain on hold. The Council of State's law record confirms the Ethical Standards Act B.E. 2562, but the record exposes an image PDF and this pass did not verify the exact text and item-level legal basis. Do not infer that section 5 alone proves the specific answer without checking the actual provision and applicable agency ethical code.
- `GAP-NEW-030`: remains excluded from the count because it duplicates the learning objective of `ADD-027` on Penal Code section 157. No replacement item is approved in this pass.

### 7.4 Duplicate-check limitation

The prior comparison covered the 27 legacy candidates against the 52 current Practice Bank rows and found no direct duplicate in that subset. A full-bank duplicate scan across all legacy `questions` rows has not been evidenced in this pass. Therefore no claim of complete legacy-bank duplicate clearance is made; all candidates remain subject to that gate.

### 7.5 Current disposition

- Communication drafts: 10 revised; awaiting final editorial and duplicate review.
- Legacy `990134`: corrected proposal text; awaiting source-row comparison and final legal sign-off.
- State Administration Act candidates: 4 hold.
- Ethical Standards Act candidates: 2 legacy holds + 1 new-draft hold.
- `GAP-NEW-030`: excluded as duplicate; replacement not yet drafted or approved.
- No Import Manifest is declared final, and the target count remains provisional until all remaining holds and the duplicate-scan gap are resolved.

### 7.6 Approval and environment gates

Staging D1 remains unchanged by this pass. Blueprint and Practice Set remain `draft`; Feature Flag remains disabled. No PR was created, no merge or deployment occurred, and Production remains unchanged. A separate explicit approval is still required before any Staging import or mapping write.

### 7.7 Full legacy-bank duplicate screen — 2026-12-27 (read-only)

A read-only screen compared the 27 proposed legacy candidates against all 147 active rows in the Staging legacy `questions` table. Character n-gram similarity was used only to surface likely overlaps; top candidates were then inspected manually. This is a screening pass, not a formal proof that every semantically similar item has been detected.

**Confirmed duplicate; exclude from this proposal:**
- `990094` and `990137` both test the one-year period for the State's recourse claim after it has paid compensation under the Tort Liability Act, section 9. Their wording and choices differ slightly, but they assess the same legal rule and answer. `990094` is currently mapped `approved` to `kpor-t18`; `990137` has no mapping row, so it is not eligible for the API's approved-mapping selection path. Do not import `990094` as a distinct question and do not substitute `990137` without separate mapping review/approval.

**High-similarity candidates manually distinguished, not marked duplicates:**
- `990054` (“rapid”) and `990102` (“smart”) both ask for an English synonym but test different target vocabulary; keep distinct subject to normal quality review.
- `990090` (legal form required to establish Bueng Kan province) and `990118` (legal form required to change the governor's powers) both key to an Act but ask about different legal actions; keep distinct subject to legal verification.
- `990088`, `990117`, and `990127` concern different aspects of provincial/departmental administration (provincial committee membership, district legal-person status, and department legal-person status). Their statutory accuracy remains on hold; the similarity screen does not clear the legal gate.

**Updated count impact:** `990094` is removed from the 27-candidate pool, leaving at most 26 legacy candidates. With `GAP-NEW-030` also excluded, the total pool has at most 98 distinct questions (43 existing + up to 26 legacy candidates + up to 29 new drafts) before legal holds, editorial review, and the remaining new-draft-vs-full-legacy duplicate check. Topic `kpor-t18` is now short by one question against its provisional target unless a distinct, eligible item is sourced and reviewed.

The 27 legacy candidates have now been screened against all 147 active legacy questions. The separate screen of all 30 new drafts against those same 147 legacy questions is recorded in section 7.8. No D1 records or mappings were changed.

### 7.8 New-draft duplicate screen against the full legacy bank — 2026-12-27 (read-only)

All 30 `GAP-NEW` draft stems were screened against all 147 active legacy `questions` rows using character n-gram similarity, followed by manual inspection of the highest-scoring pairs. This is a duplicate-risk screen, not a mathematical guarantee that no semantic overlap exists.

- No direct duplicate was identified between `GAP-NEW-001`–`GAP-NEW-029` and the active legacy bank during this screen.
- `GAP-NEW-030` remains excluded because the earlier review identified it as substantively duplicating `ADD-027` in the current Practice Bank.
- Similarity hits that were manually distinguished include `GAP-NEW-003` vs. legacy percentage-calculation items (different data/context), `GAP-NEW-006` vs. sentence-ordering items (different task structure), `GAP-NEW-010` vs. `990032` (formal logical inference vs. passage-based conclusion), and `GAP-NEW-020` vs. `990032` (different passage and evidence question).
- `GAP-NEW-029` has topical proximity to legacy ethics questions `990129`, `990131`, and `990132`, but asks about equal treatment of comparable applicants rather than political neutrality, refusal of bribery, or the purpose of ethical standards. It remains on legal hold until its exact legal basis is verified.

### 7.9 Reconciled status after review pass 2 and duplicate screens

| Group | Content/logic pass | Revised/correction pending final review | Legal hold | Duplicate/excluded | Total |
|---|---:|---:|---:|---:|---:|
| Legacy candidates | 19 | 1 (`990134`) | 6 | 1 (`990094`) | 27 |
| New drafts | 18 | 10 (`GAP-NEW-011`–`015`, `024`–`028`) | 1 (`GAP-NEW-029`) | 1 (`GAP-NEW-030`) | 30 |
| **GAP-057** | **37** | **11** | **7** | **2** | **57** |

“Content/logic pass” does not mean legal clearance, final editorial sign-off, import approval, or Blueprint mapping approval. The 10 revised communication questions still need final language review; `990134` needs source-row comparison and final legal sign-off. Six State Administration/Ethical Standards legacy items and `GAP-NEW-029` remain on legal hold. Two duplicates are excluded. The total pool therefore remains short of 100 and is not ready for import or activation.


## 8. Review pass 3 — 2026-12-27 (read-only source review + document correction)

### 8.1 Answer-key and language audit
A direct reread of the current proposal found two answer-index mismatches that had not been caught in review pass 2:
- `GAP-NEW-012`: the first choice is the keyed best response; corrected zero-based answer index from 2 to 0.
- `GAP-NEW-014`: the second choice is the keyed best response; corrected zero-based answer index from 2 to 1.

The distractors for `GAP-NEW-011`–`GAP-NEW-015` and `GAP-NEW-024`–`GAP-NEW-028` were also revised in this pass to be grammatical and more contextually plausible. These remain draft questions and still require an independent final language/editorial review; no item is marked ready solely by this edit.

### 8.2 Read-only source-row retrieval and statutory cross-check
The seven source rows `990088`, `990090`, `990117`, `990131`, `990132`, `990134`, and `990141` were re-read from Staging D1. This was a SELECT-only query; no database rows were written.

The State Administration Act candidates can be tied to the following provisions in the available Council of State-derived text:
- `990088`: section 53, composition of the provincial committee. The listed members include the governor, one deputy governor, provincial clerk, provincial public prosecutor, provincial police commander, heads of provincial departments, and provincial office head; a provincial chief judge is not listed. The item should retain the exact wording “ผู้พิพากษาหัวหน้าศาลจังหวัด” and answer index 3.
- `990090`: section 52, establishing, abolishing, or changing a province requires an Act. Answer index 3 is supported.
- `990117`: section 52 gives a province juristic-person status; section 7 lists central-government entities with that status. The district is not included in either list and is not a juristic person under this Act. Answer index 2 is supported.
- `990141`: section 18 expressly provides the ministry structure as (1) Office of the Minister, (2) Office of the Permanent Secretary, and (3) departments or equivalent named units. Answer index 0 is supported. The source-derived text shows section 18, but the consolidated text still needs current-official-version confirmation.

The Ethical Standards Act source record and an official public-sector agency's reproduction of section 5 support these points:
- `990131`: refusal of a bribe is associated with honesty/integrity under section 5(2). The current answer choice combines honesty with “ความถูกต้องชอบธรรม”; revise it to quote the specific section 5(2) wording to avoid merging multiple standards. Keep as editorial correction pending.
- `990132`: section 5 says the standards are used as the principal basis for preparing each state agency's code of ethics. The keyed answer (first choice) is supported.
- `GAP-NEW-029`: the answer “พิจารณาตามหลักเกณฑ์เดียวกันโดยไม่เลือกปฏิบัติ” is supported by section 5(6), which requires fair performance of duties without discrimination. Legal basis identified; keep a final editorial/source citation check before import.

### 8.3 Source references and limitations
- State Administration Act, sections 7, 52 and 53, Council of State-derived text (data sync shown as 11 October 2569): https://lawplayer.com/th/act/ocs-%E0%B8%A30038-1B-0001
- Ethical Standards Act, section 5(2) and 5(6), official GISTDA public-sector agency page: https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/
- Ethical Standards Act official Council of State law record: https://www.ocs.go.th/searchlaw/law-index/item/569

The State Administration Act page identifies its underlying consolidated text as updated 8 December 2553 and warns that later amendments may not be included. The provision-level content is useful for checking the legacy items but is not sufficient by itself to declare the current consolidated Act fully verified. Obtain the latest official consolidated text or compare all relevant amendments before final legal sign-off. The source page supports sections 7, 52 and 53 but section 18 for `990141` still needs a precise check. The Ethics agency page is an official government agency reproduction, but the original OCS law record is image-based; retain the official law record in the manifest and verify the exact wording against the Gazette or a text-readable official copy at the final gate.

### 8.4 Updated gate
- Answer-key corrections and distractor edits: document-only, saved on this proposal branch.
- `990088`, `990090`, `990117`: provision-level check supported; still subject to latest-consolidated-text sign-off.
- `990141`: section 18 wording and answer index checked against the Council of State-derived text; latest consolidated-version confirmation remains.
- `990131`: the item-level source wording has not been embedded in this proposal file; before acceptance, revise its answer choice to quote the specific section 5(2) wording (“ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”) rather than combining separate standards.
- `990132` and `GAP-NEW-029`: provision-level basis identified; final citation/editorial check remains.
- `990134`: corrected wording remains pending comparison with exact source row and final section 35 sign-off.
- Duplicate exclusions `990094` and `GAP-NEW-030` remain in force. No replacement questions have yet been approved.
- No D1 insert/update, mapping change, Blueprint/Practice Set activation, Feature Flag change, PR, merge, deployment, or Production change was performed.


### 8.5 Focused legal wording check
A further line-level check of the Council of State-derived State Administration Act text confirmed section 18 for `990141`: the ministry is organized as the Office of the Minister, Office of the Permanent Secretary, and departments/equivalent units. The item’s first choice is supported. The source text itself identifies the consolidated base as 8 December 2553, so this does not close the current-version legal gate.

For `990131`, the proposal contains only the candidate reference and review note, not its full choice text. The item should not be marked ready until the source row is revised to use the specific Ethical Standards Act section 5(2) wording (“ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”) and independently checked.

References: State Administration Act section 18, Council of State-derived text: https://lawplayer.com/th/act/ocs-%E0%B8%A30038-1B-0001 ; Ethical Standards Act section 5: https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/


## 9. Replacement drafts for excluded duplicate slots — 2026-12-27 (proposal only)

Two new original drafts are proposed to replace the two excluded duplicate items. They are not imported, mapped, or approved; their counts are provisional pending editorial review and a fresh duplicate scan.

### kpor-t18 — Tort Liability Act (replacement for excluded LEGACY-990094)

**GAP-NEW-031**  
เจ้าหน้าที่ของหน่วยงานของรัฐกระทำละเมิดในระหว่างปฏิบัติหน้าที่จนประชาชนได้รับความเสียหาย ตามพระราชบัญญัติความรับผิดทางละเมิดของเจ้าหน้าที่ พ.ศ. 2539 ผู้เสียหายสามารถฟ้องผู้ใดให้รับผิดได้โดยตรง  
Choices: เจ้าหน้าที่ผู้กระทำละเมิดเท่านั้น / หน่วยงานของรัฐที่เจ้าหน้าที่สังกัด / ผู้บังคับบัญชาของเจ้าหน้าที่เป็นการส่วนตัว / ไม่สามารถฟ้องเรียกค่าสินไหมทดแทนได้  
Answer: 1  
Explanation: ตามมาตรา 5 หน่วยงานของรัฐต้องรับผิดต่อผู้เสียหายเมื่อเจ้าหน้าที่กระทำละเมิดในการปฏิบัติหน้าที่ และผู้เสียหายอาจฟ้องหน่วยงานของรัฐได้โดยตรง โดยไม่ฟ้องเจ้าหน้าที่  
Difficulty: medium  
Legal reference: Tort Liability Act B.E. 2539, section 5.  
Review status: draft; verify the wording against the latest official text and perform full-bank duplicate/editorial review. This item tests the injured party's direct defendant, unlike LEGACY-990136, which tests the threshold for recourse against an officer under section 8.

### kpor-t20 — Penal Code, offences relating to official duties (replacement for excluded GAP-NEW-030)

**GAP-NEW-032**  
เจ้าพนักงานเรียกหรือรับทรัพย์สินหรือประโยชน์อื่นใดสำหรับตนเองหรือผู้อื่นโดยมิชอบ เพื่อแลกกับการกระทำหรือไม่กระทำการอย่างหนึ่งในตำแหน่งหน้าที่ แม้การกระทำนั้นจะชอบด้วยหน้าที่หรือไม่ก็ตาม พฤติการณ์นี้ตรงกับประมวลกฎหมายอาญามาตราใด  
Choices: มาตรา 147 / มาตรา 148 / มาตรา 149 / มาตรา 157  
Answer: 2  
Explanation: มาตรา 149 ครอบคลุมการเรียก รับ หรือยอมจะรับทรัพย์สินหรือประโยชน์อื่นใดโดยมิชอบ เพื่อกระทำการหรือไม่กระทำการในตำแหน่ง ไม่ว่าการนั้นจะชอบหรือมิชอบด้วยหน้าที่ ส่วน ADD-027 ทดสอบองค์ประกอบของมาตรา 157 จึงเป็นคนละบทบัญญัติและคนละประเด็นการเรียนรู้  
Difficulty: medium  
Legal reference: Penal Code, section 149.  
Review status: draft; confirm the actor scope in the statutory wording, review the distractors, and perform full-bank duplicate/editorial review before acceptance.

### 9.1 Replacement count reconciliation
- Excluded `LEGACY-990094` (duplicate of legacy `990137`) and `GAP-NEW-030` (duplicate learning objective of `ADD-027`).
- Added two draft replacements: `GAP-NEW-031` for section 5 of the Tort Liability Act and `GAP-NEW-032` for section 149 of the Penal Code.
- The provisional pool returns to a maximum of 100 distinct items: 43 currently eligible + 26 legacy candidates after exclusion + 31 new drafts including the two replacements, with `GAP-NEW-030` excluded.
- This is a planning count only. A targeted keyword screen of all 147 active legacy questions found only the already-known Tort Liability section 9 items `990094` and `990137` for the terms used in the GAP-NEW-031 check; no legacy row matched the section 149 phrase search for GAP-NEW-032. The same targeted keyword screen returned no matching row among the 52 current Practice Bank questions. This reduces obvious overlap risk but is not a complete semantic duplicate clearance; the two new drafts still require manual full-bank comparison, answer/legal review, and final mapping review. No item is counted as ready solely because it restores the arithmetic total.

Sources:
- Tort Liability Act section 5: https://lawplayer.com/th/article/ocs-%E0%B8%840068-1B-0001/m-5
- Penal Code section 149 (source sync shown as 23 September 2569): https://lawplayer.com/th/article/ocs-%E0%B8%9B0006-1D-0003/m-149

### 9.2 No-write gate
This section is a document-only proposal. Staging D1, question rows, mappings, Blueprint status, Practice Set status, and Feature Flag remain unchanged. No PR, merge, deployment, or Production modification is included.


### 9.3 Targeted duplicate-screen result
On 27 December 2569, read-only keyword screening was run against all 147 active legacy `questions` rows and all 52 current `practice_questions` rows for the new replacement concepts:
- The legacy-bank screen returned the already-known section 9 recourse-period items `990094` and `990137` for the Tort Liability query. These do not test section 5's direct-liability rule in `GAP-NEW-031`; `990136` separately tests the section 8 threshold for recourse.
- The Penal Code search for the section 149/“เรียก รับ” terms returned no legacy-bank match.
- The equivalent query against all 52 current Practice Bank rows returned no matches.

This is a targeted keyword screen only. It does not establish that every semantic duplicate has been found; keep both replacements in draft pending a manual content-level duplicate review. Read-only queries only; rows written = 0.


## 10. Follow-up editorial and legal-source pass — 2026-12-27

### 10.1 Revised communication drafts

**GAP-NEW-011 — revised wording**
- The prompt now states that the visitor does not yet know which agency is responsible.
- The keyed response asks for the type of certificate and commits to checking the responsible unit and submission point before directing the visitor.
- Answer index remains 1 (zero-based). This resolves the prior mismatch between a question asking for the exact submission point and an answer that merely referred the visitor to an information counter.

**GAP-NEW-028 — revised wording**
- The test instruction has been moved outside B's quoted dialogue.
- B's spoken line is now only “She's away from her desk at the moment.”
- The separate question asks which response offers to take a message. Answer index remains 0 (zero-based).

Both remain drafts pending independent language review and a final duplicate scan after text changes.

### 10.2 Legacy question 990131 — proposed answer wording

For 990131, use the exact Ethical Standards Act B.E. 2562 section 5(2) wording in the relevant answer choice:

“ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”

Do not combine this with section 5(3), “กล้าตัดสินใจและกระทำในสิ่งที่ถูกต้องชอบธรรม”, because those are separate statutory standards. The repository proposal does not contain the complete source-row stem and all choices for legacy item 990131, and the connected D1 inventory has not been confirmed as the actual Staging database. Therefore this is a proposed editorial correction only; do not claim the legacy source row has been changed. Keep 990131 on legal hold until the exact source row is retrieved from the confirmed Staging environment, the choice is revised there through a separately approved workflow, and the answer/explanation are independently rechecked.

### 10.3 Official-source currency check

- The Office of the Council of State law record identifies the Ethical Standards Act B.E. 2562. The readable section 5 text in the Council-of-State-synced legal text shows section 5(2), (3), (6), and the paragraph on using the standards as a principal basis for agency codes of ethics. A government agency reproduction (GISTDA) independently displays the seven principles. This supports the wording distinction for 990131 and the legal concepts behind 990132 and GAP-NEW-029, but item-level source-row review remains open.
- The Government Public Relations Department's law page publishes the State Administration Act B.E. 2534 and amendments, while the available consolidated copy is expressly through Amendment No. 8, B.E. 2553. A current official consolidated text beyond that copy was not established in this pass. Accordingly, 990088, 990090, 990117, and 990141 remain on hold; do not represent the older consolidation or a secondary legal-text mirror as conclusive proof of current law.
- Administrative Procedure Act section 35 wording is confirmed: oral administrative order, request by recipient, reasonable cause, within seven days from the date of the order, and written confirmation by the issuing official. 990134 still requires comparison against its exact legacy source row and item-level legal sign-off.

Sources:
- Council of State law search record — Ethical Standards Act B.E. 2562: https://www.ocs.go.th/searchlaw/law-index/item/569
- Council-of-State-synced readable text — Ethical Standards Act section 5: https://lawplayer.com/th/act/ocs-%E0%B8%A10047-1B-0001/section/chapter-1
- GISTDA — Ethical Standards Act section 5: https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/
- Government Public Relations Department — State Administration Act and amendments: https://law.prd.go.th/th/content/page/index/id/234588
- Administrative Procedure Act section 35 text: https://www.dla.go.th/work/kpinow/9law/law/law-cover-2539.pdf#page=11

### 10.4 Status

No legacy database row was edited. The 11 revised items are not yet ready; 990131 remains held pending source-row access and approved correction; the seven legal holds remain in place pending item-level verification and current-source confirmation. No Staging D1 writes, mapping changes, migrations, activation, merge, deployment, or Production changes were performed.


## 11. Final editorial and Staging preflight checkpoint — 2026-12-27 (document-only)

This checkpoint supersedes earlier editorial notes only where the exact item text or Staging inventory below differs. It does not approve import or authorize any D1 write.

### 11.1 Review of the 11 revised items

The 11-item review set consists of ten new drafts (GAP-NEW-011–015 and GAP-NEW-024–028) and legacy row 990134.

| Item | Current review disposition | Required before import |
|---|---|---|
| GAP-NEW-011 | Revised to ask the visitor for the certificate type and verify the responsible unit and submission point. Answer 1 remains defensible. | Independent Thai copyedit and duplicate sign-off. |
| GAP-NEW-012 | Answer 0 is the best response because it acknowledges possible delay, asks for a realistic delivery time, and offers coordination. | Independent Thai copyedit. |
| GAP-NEW-013 | Answer 1 is the best response because it checks the missing documents and confirms whether later submission is permitted. | Independent Thai copyedit; retain the cautious wording. |
| GAP-NEW-014 | Answer 1 directly explains the form step and checks understanding. | Independent Thai copyedit. |
| GAP-NEW-015 | Answer 1 appropriately clarifies deadline, format, and emphasis before starting. | Independent Thai copyedit. |
| GAP-NEW-024 | Answer 1 gives direct, usable directions to the meeting room. | Independent English copyedit. |
| GAP-NEW-025 | Answer 0 politely offers to repeat the explanation more slowly. | Independent English copyedit. |
| GAP-NEW-026 | Answer 0 proposes a specific alternative meeting time. | Independent English copyedit. |
| GAP-NEW-027 | Revised to make only answer 0 both accept the offer and request one specific task; prior choices 2 and 3 also implied acceptance and were ambiguous. | Independent English copyedit and duplicate sign-off on the revised text. |
| GAP-NEW-028 | B's spoken statement is separate from the instruction; answer 0 offers to take a message. | Independent English copyedit. |
| 990134 | Existing answer 0 (7 days) is correct but the stem and explanation omit the statutory condition of a request made with reasonable cause. | Revise the source row only after approval; exact proposed wording is in section 11.3 below. |

No answer-key change is proposed for these eleven items. The ten new drafts remain proposed content, not rows in D1.

### 11.2 Eight held items — explicit disposition

| ID | Legal basis | Review finding | Hold reason |
|---|---|---|---|
| 990088 | State Administration Act, section 53 | The keyed choice (provincial chief judge) is provision-level plausible as a person not listed among provincial committee members. | Verify the exact consolidated official text and compare the full source row/options. |
| 990090 | State Administration Act, section 52 | The keyed choice (Act) is provision-level supported for establishing a province. | Verify current consolidated official text and the source-row context. |
| 990117 | State Administration Act, sections 7 and 52 | The district is not included in the statutory juristic-person lists cited by the explanation. | Verify current consolidated official text and ensure the explanation distinguishes central agencies from provinces. |
| 990141 | State Administration Act, section 18 | The keyed choice reflects the ministry's internal structure. | Verify current consolidated official text and exact statutory terminology. |
| 990131 | Ethical Standards Act, section 5(2) | Current choice 0 combines the wording of separate standards and is not the exact section 5(2) clause. | Proposed correction below; source row has not been edited. |
| 990132 | Ethical Standards Act, section 5, paragraph two | Current choice 0 expresses the right concept but should use the statutory formulation more closely. | Proposed correction below; source row/options still require final comparison. |
| GAP-NEW-029 | Ethical Standards Act, section 5(6) | The intended answer (apply the same criteria fairly without discrimination) is supported. | Confirm final wording and citation, including whether the relevant agency code adds a more specific rule. |
| 990134 | Administrative Procedure Act, section 35 | Answer 0 (7 days) is correct, but the statutory condition of reasonable cause is missing from the item. | Revise the source row after separate approval and recheck the complete stem, choices, and explanation. |

The six legacy legal questions requested for focused review are 990088, 990090, 990117, 990141, 990131, and 990132. The additional two held items are GAP-NEW-029 and 990134. All eight remain excluded from the import-ready set.

### 11.3 Exact correction proposals — no database edits

**990131 — proposed choice 0:** “ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”  
Keep “กล้าตัดสินใจและกระทำในสิ่งที่ถูกต้องชอบธรรม” as the separate section 5(3) standard, not merged into choice 0. Proposed explanation: “การปฏิเสธสินบนสะท้อนความซื่อสัตย์สุจริตและความรับผิดชอบต่อหน้าที่ ตามมาตรา 5(2) แห่งพระราชบัญญัติมาตรฐานทางจริยธรรม พ.ศ. 2562”

**990132 — proposed choice 0:** “ใช้เป็นหลักสำคัญในการจัดทำประมวลจริยธรรมของหน่วยงานของรัฐ”  
Proposed explanation: “มาตรา 5 วรรคสองกำหนดให้มาตรฐานทางจริยธรรมตามวรรคหนึ่งเป็นหลักสำคัญในการจัดทำประมวลจริยธรรมของหน่วยงานของรัฐ”

**990134 — proposed stem:** “กรณีคำสั่งทางปกครองเป็นคำสั่งด้วยวาจา หากผู้รับคำสั่งร้องขอโดยมีเหตุอันสมควร เจ้าหน้าที่ผู้ออกคำสั่งต้องยืนยันคำสั่งเป็นหนังสือเมื่อร้องขอภายในระยะเวลาใดนับแต่วันที่มีคำสั่ง”  
Choices remain 7 วัน / 15 วัน / 30 วัน / 45 วัน; answer index remains 0.  
Proposed explanation: “ตามมาตรา 35 ผู้รับคำสั่งต้องร้องขอโดยมีเหตุอันสมควรภายในเจ็ดวันนับแต่วันที่มีคำสั่งด้วยวาจา แล้วเจ้าหน้าที่ผู้ออกคำสั่งจึงมีหน้าที่ยืนยันคำสั่งเป็นหนังสือ”

These are proposal-only edits. No legacy source row was changed.

### 11.4 Verified Staging inventory — read-only

- Confirmed database: kp_exam_platform_staging, D1 ID 1c5fd65b-88d5-45da-90c0-543421f90576, matching workers/api/wrangler.staging.jsonc.
- D1 catalogue contains 34 tables, including practice_questions, practice_question_blueprint_mappings, practice_exam_sets, questions, and the relevant blueprint tables.
- The schema supports the intended import path: practice_questions stores the practice-bank item; practice_question_blueprint_mappings stores its topic mapping and review status. The table has source_question_ref, quality_status, selection_status, and answer/explanation fields. This is not a request to create or alter tables.
- Migration ledger is present through 0015_practice_question_selection_status.
- Target Blueprint kpor-gpa3-100-v1 and Practice Set kpor-practice-blueprint-100-v1 both remain draft.
- Current target Practice Bank: 52 active rows; 43 meet the API eligibility rules (active, ready/corrected, available, and at least one approved mapping); 6 are reserved; 3 are currently ineligible because their only mapping is pending (ADD-006, ADD-007, ADD-010). No non-ready quality rows were found in the active target set.
- All queries were read-only; reported rows written = 0.

### 11.5 Duplicate decisions and remaining count

- Exclude legacy 990094 because it duplicates 990137 on the section 9 recourse period. 990137 currently has no approved legacy Blueprint mapping and is not a substitute under the current selection rules.
- Exclude GAP-NEW-030 because it duplicates the learning objective of ADD-027 (Penal Code section 157).
- GAP-NEW-031 is a distinct section 5 Tort Liability Act draft about the injured party's direct defendant; it is not the section 8 recourse threshold in 990136 or the section 9 recourse period in 990094/990137.
- GAP-NEW-032 is a section 149 Penal Code draft about demanding/receiving a benefit; ADD-027 tests section 157. They are different provisions and learning objectives.
- The arithmetic planning ceiling remains 43 eligible + 26 non-duplicate legacy candidates + 31 new drafts = 100. It is not an import-ready count: seven of the legacy candidates are among the eight holds, one new draft is held, ten revised items await independent review, and GAP-NEW-031/032 remain draft replacements. The arithmetic subtotal outside the listed holds, pending revised items, and draft replacements is 80, but it is not a verified or import-ready count because the remaining legacy candidates and new drafts still require full content, answer-key, duplicate, and mapping sign-off.

### 11.6 Current decision

**BLOCKED — NOT FINAL / NOT APPROVED FOR IMPORT.** The six State Administration Act/Ethical Standards legacy legal items, GAP-NEW-029, and 990134 remain held; ten revised new drafts still need independent copyedit/duplicate sign-off; and both replacement drafts remain unapproved. Do not generate or execute an import write set until these gates close and the exact 100-item list is independently reconciled.

No D1 writes, source-row updates, mapping changes, activation, Feature Flag changes, merge, deployment, or Production changes were performed in this checkpoint.


## 12. Legal/source-row verification pass — 2026-12-27 (read-only)

This pass retrieved the seven legacy legal source rows directly from the confirmed Staging D1 database and compared their stems, choices, answer indexes, explanations, and approved legacy topic mappings with the cited statutory provisions. The queries were read-only; rows written = 0.

### 12.1 Source-row and mapping read-back

| Legacy ID | Source ref | Topic mapping | Mapping status | Source-row finding |
|---|---|---|---|---|
| 990088 | 26 | kpor-t15 | approved | Stem asks for a person who is not a provincial committee member; answer index 3 (provincial chief judge) is supported by section 53's membership list. |
| 990090 | 28 | kpor-t15 | approved | Establishment of Bueng Kan as a province falls under section 52; answer index 3 (Act) is supported. |
| 990117 | 15B | kpor-t15 | approved | Under sections 7 and 52, central agencies listed in section 7 and provinces have juristic-person status; district is not included. Answer index 2 is supported. |
| 990141 | 39B | kpor-t15 | approved | Section 18 lists the Office of the Minister, Office of the Permanent Secretary, and departments or other named parts. Answer index 0 is the best available choice but should be expanded to the exact statutory wording. |
| 990131 | 29B | kpor-t19 | approved | Current stem about refusing a bribe can reasonably engage both integrity (s.5(2)) and courage to do what is right (s.5(3)); current choice 0 also combines those separate standards. Revise stem and choice to isolate s.5(2). |
| 990132 | 30B | kpor-t19 | approved | Answer index 0 expresses the correct purpose, but should use the statutory phrase “หลักสำคัญในการจัดทำประมวลจริยธรรมของหน่วยงานของรัฐ”. |
| 990134 | 32B | kpor-t17 | approved | Answer index 0 (7 days) is correct, but the stem and explanation omit the statutory “มีเหตุอันสมควร” condition in section 35. |

All seven rows already have approved legacy mappings to the topic IDs shown above. This confirms mapping state only; it does not authorize copying these legacy rows into the separate Practice Bank.

### 12.2 Proposed editorial dispositions — no source-row edits

- **990088:** retain answer index 3. Expand the explanation to identify the statutory members listed in section 53 and state that a provincial chief judge is not among them.
- **990090:** retain answer index 3. Explain that section 52 requires an Act for the establishment, abolition, or alteration of provincial boundaries.
- **990117:** retain answer index 2. Explain the juristic-person lists in sections 7 and 52 and avoid implying that section 7 itself lists provincial administration.
- **990141:** retain answer index 0, but revise that choice to “สำนักงานรัฐมนตรี สำนักงานปลัดกระทรวง และกรมหรือส่วนราชการที่เรียกชื่ออย่างอื่น” and align the explanation with section 18.
- **990131:** revise the stem to focus on truthful reporting and not concealing material facts in official work, rather than the broader act of refusing a bribe. Replace choice 0 with “ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”; retain answer index 0. Keep section 5(3) as a separate distractor.
- **990132:** replace choice 0 with “ใช้เป็นหลักสำคัญในการจัดทำประมวลจริยธรรมของหน่วยงานของรัฐ”; retain answer index 0 and align the explanation with section 5, paragraph two.
- **990134:** use the revised stem and explanation in section 11.3; retain answer index 0 and explicitly include the reasonable-cause condition.

**GAP-NEW-029:** its current answer index 1 (“พิจารณาตามหลักเกณฑ์เดียวกันโดยไม่เลือกปฏิบัติ”) is consistent with section 5(6), “ปฏิบัติหน้าที่อย่างเป็นธรรมและไม่เลือกปฏิบัติ”. Keep the answer key; retain independent editorial review and exact citation check before import.

### 12.3 Legal source references and confidence boundary

- State Administration Act, section 53: Department of Marine legal implementation page: https://laws.md.go.th/laws-implement/home/detail/8/?sID=8 ; section text also available at https://deka.in.th/laws/พ0038-1b-0001/53
- State Administration Act, sections 7 and 52: https://deka.in.th/laws/พ0038-1b-0001/7 and https://deka.in.th/laws/พ0038-1b-0001/52
- State Administration Act, section 18: https://lawplayer.com/th/article/ocs-%E0%B8%A30038-1B-0001/m-18
- Ethical Standards Act, section 5: Government agency reproduction (GISTDA): https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/ ; Council of State law record: https://www.ocs.go.th/searchlaw/law-index/item/569
- Administrative Procedure Act, section 35: Department of Local Administration PDF: https://www.dla.go.th/work/kpinow/9law/law/law-cover-2539.pdf#page=11

The State Administration Act source set confirms the cited provision wording for this item-level review, but the official consolidated copy located in this pass is through Amendment No. 8, B.E. 2553. Do not describe this as proof that no later amendment exists. Before import, retain a final legal-version check against the current official consolidated text or obtain independent legal reviewer sign-off.

### 12.4 Updated disposition

The seven source rows and their mappings are now verified as present and readable in the confirmed Staging database. Four State Administration Act answer keys are supported at provision level; 990141 needs a wording refinement. 990131 requires a stem/choice rewrite to remove overlap between statutory standards. 990132 and 990134 require wording refinements. GAP-NEW-029 is supported by section 5(6).

These findings close the initial source-row-access gap but do not close the independent review, full legacy-candidate audit, duplicate audit, or current-law-version sign-off gates. No source row, mapping, Practice Bank row, Blueprint/Practice Set status, Feature Flag, Migration, deployment, or Production data was changed. Status remains **BLOCKED — NOT APPROVED FOR IMPORT**.
