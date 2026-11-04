export const QUEST_TYPES=[
{id:"general",name:"일반",description:"아직 분야를 정하지 않은 할 일이에요.",license:null},
{id:"weeding",name:"제초",description:"청소·정리·생활 루틴을 끝내고 제초검정증을 준비해요.",license:"weeding"},
{id:"raid",name:"토벌",description:"과제·운동·어려운 일을 토벌 퀘스트로 정해요.",license:null},
{id:"work",name:"아르바이트",description:"업무·알바·작업을 끝내고 슈퍼아르바이터를 준비해요.",license:"work"},
{id:"alcohol",name:"술 자격 공부",description:"요리·음료·미식 공부를 내가 정한 퀘스트로 기록해요.",license:"alcohol"}
];
export const QUEST_IDS=QUEST_TYPES.map(q=>q.id);
export function questType(id){return QUEST_TYPES.find(q=>q.id===id)||QUEST_TYPES[0]}
export const WORLD_LICENSES=[
{id:"weeding",name:"제초검정증",original:"草むしり検定",questType:"weeding",requiredDays:3,description:"제초 퀘스트를 서로 다른 3일에 완료해요.",character:{name:"치이카와",x:0,w:335,h:362}},
{id:"work",name:"슈퍼아르바이터",original:"スーパーアルバイター",questType:"work",requiredDays:10,description:"아르바이트 퀘스트를 서로 다른 10일에 완료해요.",character:{name:"시사",x:2636,w:400,h:355}},
{id:"alcohol",name:"술면허증",original:"お酒の資格",questType:"alcohol",requiredDays:10,description:"술 자격 공부 퀘스트를 서로 다른 10일에 완료해요.",character:{name:"쿠리만쥬",x:1457,w:308,h:365}}
];
export const LICENSE_SOURCE="https://www.gourmandise.jp/view/item/000000011112";
export function questLicenseProgress(tasks,today){
 const dates=new Map(QUEST_IDS.map(id=>[id,new Set()]));
 for(const t of tasks){if(!t.done||!t.completedAt||!Number.isFinite(Date.parse(t.completedAt)))continue;const date=new Date(t.completedAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"});if(date<=today)dates.get(questType(t.questType).id).add(date)}
 const progress=QUEST_TYPES.map(q=>({...q,days:dates.get(q.id).size}));
 const licenses=WORLD_LICENSES.map(license=>{const days=[...dates.get(license.questType)].sort();return {...license,count:days.length,earnedOn:days[license.requiredDays-1]||null}});
 return {questProgress:progress,licenses};
}
