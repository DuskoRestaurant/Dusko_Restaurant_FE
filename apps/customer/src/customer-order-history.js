export function customerItemStatus(order,item){
  if(order.status==='CANCELLED')return ['cancelled','Đã từ chối'];
  if(order.status==='AWAITING_CONFIRMATION')return ['waiting','Chờ xác nhận'];
  if(item.servedAt)return ['served','Đã lên bàn'];
  if(item.kdsStatus==='DONE')return ['ready','Sẵn sàng'];
  if(item.kdsStatus==='COOKING')return ['cooking','Đang chế biến'];
  if(item.kdsStatus==='WAITING')return ['waiting','Đang chuyển tới bếp'];
  return ['waiting','Chờ chế biến'];
}
