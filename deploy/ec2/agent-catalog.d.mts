export type AgentId=string;
export type Agent={id:AgentId;name:string;folderName:string;questType:"general"|"weeding"|"raid"|"work"|"alcohol";color:string;role:string;tone:string;instructions?:string;portraitId?:string;portrait:{x:number;w:number;h:number}};
export const AGENTS:Agent[];export const AGENT_IDS:AgentId[];export function agentById(id?:string|null,agents?:Agent[]):Agent|undefined;
export type AgentTask={id:string;agentId:AgentId;title:string;notes:string;scheduledFor:string|null;due:string|null;starred:boolean};
export type AgentPlan={id:string;tasks:AgentTask[];messages:{agentId:AgentId;message:string}[];calls:number;createdAt:string;agents?:Agent[]};

export const PORTRAITS:Record<string,{name:string;x:number;w:number;h:number}>;
