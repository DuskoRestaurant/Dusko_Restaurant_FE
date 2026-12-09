// Authenticator sign-in: trusted-device storage and the dialogs a login may need.
import { createElement } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { EnrollmentDialog, MfaDialog, ReconfigureDialog } from './AuthDialogs.jsx';
const trustedKey=username=>`dusko_trusted_device_${username}`;
export function getTrustedDevice(username){try{const raw=localStorage.getItem(trustedKey(username));if(!raw)return null;const data=JSON.parse(raw);if(!data.token||!data.expiresAt||new Date(data.expiresAt)<=new Date()){localStorage.removeItem(trustedKey(username));return null;}return data;}catch{localStorage.removeItem(trustedKey(username));return null;}}
export function setTrustedDevice(username,token,expiresAt){try{localStorage.setItem(trustedKey(username),JSON.stringify({token,expiresAt}));}catch{}}
export function clearTrustedDevice(username){try{localStorage.removeItem(trustedKey(username));}catch{}}
export async function forgetTrustedDevice(request,username){const stored=getTrustedDevice(username);if(stored){try{await request('/api/auth/trusted-device',{method:'DELETE',body:{trustedDeviceToken:stored.token}});}catch{}}clearTrustedDevice(username);}

export async function completeMfaLogin(result,request,username){
 if(!result.mfaRequired)return result;
 if(result.enrollmentRequired||!result.challengeToken)throw Error('Tài khoản chưa được cấp quyền thiết lập Authenticator. Liên hệ người vận hành hệ thống.');
 const setup=result.setupRequired?await request('/api/auth/mfa/setup',{method:'POST',body:{challengeToken:result.challengeToken}}):null;
 return new Promise((resolve,reject)=>{
  let done=false;
  openDialog(dispose=>createElement(MfaDialog,{result,setup,request,
   remember(verified){if(username&&verified.trustedDeviceToken&&verified.trustedDeviceExpiresAt)setTrustedDevice(username,verified.trustedDeviceToken,verified.trustedDeviceExpiresAt);},
   onVerified(verified,close){done=true;close();resolve(verified);},
   onClose(){dispose();if(!done)reject(Error('Đã hủy xác thực. Vui lòng đăng nhập lại khi sẵn sàng.'));}}));
 });
}
function authorizeEnrollment(request,username,password){
 return new Promise((resolve,reject)=>{
  let done=false;
  openDialog(dispose=>createElement(EnrollmentDialog,{request,username,password,
   onAuthorized(result,close){done=true;close();resolve(result);},
   onClose(){dispose();if(!done)reject(Error('Đã hủy thiết lập xác thực.'));}}));
 });
}
export async function authenticatorLogin(request,username,password,onProgress=()=>{}){
 const stored=getTrustedDevice(username);
 let result=await request('/api/auth/login',{method:'POST',body:{username,password,...(stored?{trustedDeviceToken:stored.token}:{})}});
 if(result.token&&!result.mfaRequired)return {token:result.token,user:result.user,usedTrustedDevice:!!stored};
 if(stored&&result.mfaRequired)clearTrustedDevice(username);
 if(result.enrollmentRequired){
  onProgress('Cần mã cấp quyền từ người vận hành để thiết lập Authenticator.');
  result=await authorizeEnrollment(request,username,password);
 }
 onProgress(result.setupRequired?'Liên kết Authenticator sau khi đã xác minh quyền thiết lập.':'Nhập mã từ ứng dụng Authenticator đã liên kết để tiếp tục.');
 const verified=await completeMfaLogin(result,request,username);
 return {token:verified.token,user:verified.user};
}
export function reconfigureAuthenticator(request,onDone){
 openDialog(dispose=>createElement(ReconfigureDialog,{request,complete:challenge=>completeMfaLogin(challenge,request),onDone,onClose:dispose}));
}
