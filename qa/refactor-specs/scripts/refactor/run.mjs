import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const args=process.argv.slice(2), phase=Number(args[0]);
if(![1,2,3,4].includes(phase)){console.error('Usage: node scripts/refactor/run.mjs 1|2|3|4 [--only]');process.exit(2);}
const phases=args.includes('--only')?[phase]:Array.from({length:phase},(_,i)=>i+1);
const root=resolve(process.env.LN_ROOT||process.cwd());
const run=a=>spawnSync(process.execPath,a,{stdio:'inherit',cwd:root,env:process.env}).status??1;
const unit=run(['--test','--test-timeout=15000',...phases.map(n=>`qa/refactor/unit/p${n}.test.mjs`)]);
const stat=run(['scripts/refactor/check-static.mjs',String(phase)]);
process.exitCode=unit||stat;
