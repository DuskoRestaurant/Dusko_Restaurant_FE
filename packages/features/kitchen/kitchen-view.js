// Kitchen helpers shared by the admin kitchen page and the staff kitchen workspace (KitchenWorkspace.jsx).
// The bare imports keep the stylesheet order of the former HTML kitchen panel.
import './kitchen-dispatch.js';
import '@dusko/ui/components/feedback.js';
import '../service/product-photo.js';
import './kitchen-scheduling.js';

export function kitchenAgeText(ms) {
  const minutes=Math.floor(ms/60000);
  if(minutes>=1440)return `${Math.floor(minutes/1440)} ngày ${Math.floor(minutes%1440/60)} giờ`;
  if(minutes>=60)return `${Math.floor(minutes/60)} giờ ${minutes%60} phút`;
  return `${String(minutes).padStart(2,'0')}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')}`;
}
