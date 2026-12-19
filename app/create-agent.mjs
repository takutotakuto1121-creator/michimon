import { createAgent } from './foundry.mjs';
import { operatorAgentName,operatorInstructions } from './operator-estimates.mjs';
try{
  const {name,created,version}=await createAgent(process.argv.includes('--operator')?
    {name:operatorAgentName,instructions:operatorInstructions}:undefined);
  console.log(created?'エージェントを作成しました: '+name+' / '+(version||'v1'):'既存のエージェントを確認しました: '+name);
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
