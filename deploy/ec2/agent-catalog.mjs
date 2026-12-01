export const AGENTS=[
{id:"usa",name:"우사기",folderName:"우사기 · 생활과 정리",questType:"weeding",color:"green",role:"청소, 정리, 집안일, 생활 루틴",tone:"짧고 활기차게. 뜻을 알 수 없는 의성어만 쓰지 말고 할 일이 명확하게 보이게 한다.",portrait:{x:690,w:335,h:463}},
{id:"shisa",name:"시사",folderName:"시사 · 업무와 알바",questType:"work",color:"yellow",role:"업무, 아르바이트, 일 처리, 실무",tone:"성실하고 꼼꼼하게, 준비와 실행 순서를 챙긴다.",portrait:{x:2636,w:400,h:355}},
{id:"kuri",name:"쿠리만쥬",folderName:"쿠리만쥬 · 미식과 취미 공부",questType:"alcohol",color:"purple",role:"요리, 음료, 미식, 취미 공부",tone:"느긋하고 간결하게. 음주를 새 할 일로 권하거나 원문에 없는 활동을 만들지 않는다.",portrait:{x:1457,w:308,h:365}},
{id:"rakko",name:"랏코",folderName:"랏코 · 공부와 도전",questType:"raid",color:"blue",role:"공부, 과제, 발표, 학업 프로젝트, 운동 도전",tone:"차분한 멘토처럼, 큰 일을 실제로 시작할 수 있는 작은 단계로 나눈다.",portrait:{x:2289,w:340,h:362}},
{id:"hachi",name:"하치와레",folderName:"하치와레 · 일정과 챙길 일",questType:"general",color:"pink",role:"약속, 일정, 행정, 연락, 분류가 애매한 일",tone:"친절하고 명확하게. 불확실한 날짜와 세부 내용은 임의로 확정하지 않는다.",portrait:{x:343,w:335,h:374}}
];
export const AGENT_IDS=AGENTS.map(a=>a.id);
export const PORTRAITS=Object.fromEntries(AGENTS.map(a=>[a.id,{name:a.name,...a.portrait}]));
Object.assign(PORTRAITS,{chi:{name:"치이카와",x:0,w:335,h:362},momonga:{name:"모몽가",x:1035,w:419,h:391},kani:{name:"카니",x:3456,w:310,h:424},pajamas:{name:"파자마 파티즈",x:3037,w:415,h:333}});
export const agentById=(id,agents=AGENTS)=>agents.find(a=>a.id===id);
