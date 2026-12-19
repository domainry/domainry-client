import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';

const reviewer = {id:'builtin-reviewer', name:'Reviewer', agentType:'reviewer', isInner:true,
  color:'blue', description:'只读审查当前项目的代码变更', disabled:false};

type Role = {
  id: string;
  name: string;
  description: string;
  prompt: string;
  color: string;
  disabled: boolean;
};
type Runtime = Pick<LocalCodeRuntime,'subagentSettings'>;

function fields(input: {name:string; description:string; content:string; color?:string; model?:string}) {
  if (input.model) throw Error('子代理跟随当前 CLI 的模型');
  const name = input.name.trim();
  const description = input.description.trim();
  const prompt = input.content.trim();
  if (!/^[a-zA-Z0-9-]{1,20}$/.test(name) || !description || !prompt) throw Error('请检查名称、描述和提示词');
  if (name.toLowerCase() === 'reviewer') throw Error('Reviewer 是内置代码审查助手，请使用其他名称');
  return { name, description, prompt, color:input.color ?? 'blue' };
}

function duplicateName(name: string, rows: Role[]) {
  for (let i=2; i<=rows.length+2; i++) {
    const suffix = '-' + i;
    const candidate = name.slice(0,20-suffix.length) + suffix;
    if (!rows.some(row => row.name.toLowerCase() === candidate.toLowerCase())) return candidate;
  }
  throw Error('请使用其他名称');
}

export async function subagents(runtime:Runtime, action:string, [a,b]:any[], changed:()=>void) {
  const {content,revision} = await runtime.subagentSettings();
  const rows:Role[] = JSON.parse(content || '[]');
  const enabled = rows.filter(row => !row.disabled);
  switch (action) {
    case 'getSubagents': return rows;
    case 'findByName': return a === 'Reviewer' ? reviewer : enabled.find(row=>row.name===a);
    case 'search': {
      const q = String(a ?? '').trim().toLowerCase();
      const results = enabled.flatMap(({id,name,color,description})=>{
        const start = name.toLowerCase().indexOf(q);
        if (start < 0 && !description.toLowerCase().includes(q)) return [];
        return [{ id,name,color,description,agentType:id,score:start===0?2:1,
          highlights:q && start>=0 ? [[start,start+q.length]] : [] }];
      });
      if ('reviewer'.startsWith(q) || reviewer.description.includes(q)) {
        return [...results, {...reviewer, score:1, highlights:q && 'reviewer'.startsWith(q) ? [[0,q.length]] : []}];
      }
      return results;
    }
  }
  const index = rows.findIndex(row=>row.id===a);
  const previous = rows[index];
  if (action === 'add') {
    rows.push({id:crypto.randomUUID(),...fields(a),disabled:false});
  } else {
    if (!previous) throw Error('子代理已删除，请刷新列表');
    switch (action) {
      case 'update': rows[index]={...previous,...fields(b)}; break;
      case 'delete': rows.splice(index,1); break;
      case 'duplicate': rows.push({...previous,id:crypto.randomUUID(),name:duplicateName(previous.name,rows)}); break;
      case 'setDisabled':
        if (typeof b !== 'boolean') throw Error('子代理状态无效');
        previous.disabled=b;
        break;
      default: throw Error('未知子代理操作');
    }
  }
  if (new Set(rows.map(row=>row.name.toLowerCase())).size !== rows.length) throw Error('子代理名称重复');
  await runtime.subagentSettings({content:JSON.stringify(rows),revision});
  changed();
}
