// Node 22.18+ (native TypeScript stripping). Use on an isolated test DB only.
import {hustlyApi,HACK_ID} from './client.ts';
import {strict as assert} from 'node:assert';
const url=process.env.API_URL || 'http://127.0.0.1:8000/api/v1';
const [a,b,o]=['participant_a','participant_b','organizer'].map(role=>hustlyApi(role,url));
const ask=(client,message)=>client.chat({competition_id:HACK_ID,message});
assert.equal((await a.health()).status,'ok');
assert.equal((await a.competitions()).total,204);
assert.equal((await o.issues()).length,0,'Start with an isolated empty test database.');
const one=await ask(a,'21h hay 23h59 mới hết hạn nộp bài?');
assert.equal(one.type,'conflict');
const issue=await a.report(one.message_id);
const two=await ask(b,'22h nộp được không?');
assert.equal(two.type,'pending_verification');
const joined=await b.follow(two.issue.id);
assert.equal(joined.unique_user_count,2);
const review=await o.review(issue.id);
assert.equal(review.status,'under_review');
await o.resolve(issue.id,{official_answer:'Hạn nộp 21:00 ngày 19/12/2026.',source_ids:review.sources.map(s=>s.id)});
for(const client of [a,b]){
 const notes=await client.notifications();
 assert.equal(notes.length,1);assert.equal((await client.read(notes[0].id)).is_read,true);
}
assert.equal((await ask(b,'deadline')).type,'verified');
console.log('OK: TypeScript SDK → HTTP → FastAPI → SQLite, 204 events, two participants, one issue, two notifications.');
