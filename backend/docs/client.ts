import type {ChatIn, ChatResponse, Competition, Conversation, Issue, Message, Notification, Page, Resolve} from './types';
export const HACK_ID = "1bc0393a-5b01-4608-9a4d-13d2ec9d479e";
export type DemoUser = 'participant_a' | 'participant_b' | 'organizer';
export function hustlyApi(role: DemoUser, url = "http://localhost:8000/api/v1") {
  const root = url.replace(/\/$/,'');
  const id = encodeURIComponent;
  async function request<T>(path:string, method = 'GET', body?:unknown): Promise<T> {
    const res = await fetch(root+path, {
      method, cache:'no-store',
      headers: {'X-Demo-User':role, ...(body === undefined ? {} : {'Content-Type':'application/json'})},
      body:body === undefined ? undefined : JSON.stringify(body)
    });
    const json = await res.json();
    if (!res.ok) throw Object.assign(new Error(json.error?.message ?? 'Lỗi API'),{status:res.status,code:json.error?.code});
    return json as T;
  }
  return {
    health:()=>request<{status:string}>('/health'),
    competitions:(q='',page=1,size=10)=>request<Page>('/competitions?'+new URLSearchParams({q,page:String(page),page_size:String(size)})),
    competition:(cid:string)=>request<Competition>('/competitions/'+id(cid)),
    chat:(payload:ChatIn)=>request<ChatResponse>('/chat','POST',payload),
    conversations:()=>request<Conversation[]>('/conversations'),
    messages:(cid:string)=>request<Message[]>('/conversations/'+id(cid)),
    report:(mid:string)=>request<Issue>('/issues','POST',{message_id:mid}),
    issues:(filters:{competition_id?:string,status?:Issue['status']}={})=>request<Issue[]>('/issues?'+new URLSearchParams(filters)),
    issue:(k:string)=>request<Issue>('/issues/'+id(k)),
    follow:(k:string)=>request<Issue>('/issues/'+id(k)+'/follow','POST'),
    review:(k:string)=>request<Issue>('/issues/'+id(k)+'/status','PATCH',{status:'under_review'}),
    resolve:(k:string,body:Resolve)=>request<Issue>('/issues/'+id(k)+'/resolve','POST',body),
    reject:(k:string,reason:string)=>request<Issue>('/issues/'+id(k)+'/reject','POST',{reason}),
    notifications:()=>request<Notification[]>('/notifications'),
    read:(k:string)=>request<Notification>('/notifications/'+id(k)+'/read','PATCH'),
    reset:()=>request<{ok:boolean}>('/demo/reset','POST')
  };
}
