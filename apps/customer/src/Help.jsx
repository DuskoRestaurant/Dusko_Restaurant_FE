import { useRef, useState } from 'react';

const SUGGESTIONS = ['Món gỏi cuốn gồm những nguyên liệu nào?', '2 người, ngân sách 400.000đ nên gọi món nào?', 'Có combo nào đã được nhà hàng duyệt?', 'Tôi muốn món ít cay thì ghi chú ở đâu?', 'Muốn đổi món đã gửi thì làm thế nào?'];
const GREETING = 'Bạn đang phân vân chọn món? Tôi có thể giải thích nguyên liệu của món, gợi ý theo số người, ngân sách, combo đã duyệt hoặc hướng dẫn yêu cầu phục vụ. Hãy ghi đầy đủ nhu cầu trong mỗi câu hỏi nhé.';

/** Restaurant assistant chat (answers come from the API). */
export function Help({ token, request }) {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState([{ text: GREETING, className: 'answer' }]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const input = useRef(null), messages = useRef(null);
  const show = value => { setOpen(value); if (value) setTimeout(() => input.current?.focus()); };
  const append = (text, className) => { setLog(items => [...items, { text, className }]); setTimeout(() => { if (messages.current) messages.current.scrollTop = messages.current.scrollHeight; }); };
  async function submit(event) {
    event.preventDefault();
    const text = question.trim(); if (sending || !text) return;
    setQuestion(''); setSending(true); append(text, 'question');
    try { const result = await request(`/api/public/tables/${token}/chat`, { method: 'POST', body: JSON.stringify({ message: text }) }); append(result.answer, 'answer'); }
    catch (error) { append(error.message, 'answer'); }
    finally { setSending(false); }
  }
  return (
    <aside className="restaurant-help">
      <button className="help-toggle" aria-expanded={open} aria-controls="restaurant-chat" aria-label="Hỏi nhà hàng" title="Hỏi nhà hàng" onClick={() => show(!open)}><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-3 2v-7a8 8 0 1 1 18-3Z" strokeLinejoin="round" /><path d="M7 10h8M7 14h5" strokeLinecap="round" /></svg></button>
      <section id="restaurant-chat" hidden={!open}>
        <div className="help-heading"><h2>Trợ lý nhà hàng</h2><button className="help-close" aria-label="Đóng chat" onClick={() => show(false)}>×</button></div>
        <p className="help-disclosure">Hỗ trợ bởi Gemini. Câu hỏi, thực đơn và tên nguyên liệu được gửi tới Google để trả lời. Không gửi thông tin cá nhân.</p>
        <div className="help-messages" role="log" aria-live="polite" ref={messages}>{log.map((item, index) => <p key={index} className={item.className}>{item.text}</p>)}</div>
        <div className="help-suggestions" aria-label="Câu hỏi gợi ý">{SUGGESTIONS.map(text => <button key={text} type="button" title={text} onClick={() => { setQuestion(text); input.current?.focus(); }}>{text}</button>)}</div>
        <form onSubmit={submit}><label htmlFor="restaurant-question">Bạn cần hỗ trợ gì?</label><textarea ref={input} id="restaurant-question" maxLength={1000} required rows={2} placeholder="Ví dụ: 2 người, ngân sách 400.000đ, nên gọi món nào?" value={question} onChange={event => setQuestion(event.target.value)} /><button type="submit" disabled={sending}>{sending ? 'Đang trả lời…' : 'Gửi câu hỏi'}</button></form>
      </section>
    </aside>
  );
}
