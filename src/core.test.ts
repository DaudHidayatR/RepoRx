import{describe,expect,it}from'bun:test';import{analyzeRepository,coverageCounts,extractContext,markdown,normalizeArchivePath,redact,redactLine}from'./core';import{EXPLAIN,RULE_COUNT,posture,ruleInfo}from'./rules';import type{Finding,Repository}from'./types';
const repo=(files:Record<string,string>):Repository=>({name:'fixture',source:'zip',files:Object.entries(files).map(([path,content])=>({path,content,size:content.length,kind:'text'})),stats:{discovered:Object.keys(files).length},skipped:[],partial:false});const ids=(files:Record<string,string>)=>analyzeRepository(repo(files)).findings.map(x=>x.ruleId);
const cases:[string,Record<string,string>,Record<string,string>][]=[
['GHA-001',{'.github/workflows/x.yml':'permissions: write-all'},{'.github/workflows/x.yml':'permissions:\n  contents: read'}],
['GHA-002',{'.github/workflows/x.yml':'steps:\n- uses: owner/action@main'},{'.github/workflows/x.yml':'steps:\n- uses: owner/action@0123456789012345678901234567890123456789\n- uses: ./local'}],
['GHA-003',{'.github/workflows/x.yml':'on: pull_request_target'},{'.github/workflows/x.yml':'on: pull_request'}],
['GHA-004',{'.github/workflows/x.yml':'run: echo ${{ github.event.pull_request.title }}'},{'.github/workflows/x.yml':'env:\n TITLE: ${{ github.event.pull_request.title }}\nrun: echo "$TITLE"'}],
['SEC-001',{'x.txt':'-----BEGIN PRIVATE KEY-----'},{'x.txt':'public key documentation'}],
['SEC-002',{'x.txt':'ghp_123456789012345678901234567890123456'},{'x.txt':'ghp_short_example'}],
['SEC-003',{'x.txt':'postgres://alice:strongpassword@db.example/app'},{'x.txt':'postgres://db.example/app'}],
['SEC-004',{'x.txt':'api_key=Ab3dEf6hIj9Lm2Np5Qr8St1Vw4Xz'},{'x.txt':'api_key=your_api_key'}],
['DOC-001',{Dockerfile:'FROM alpine\nUSER root'},{Dockerfile:'FROM alpine@sha256:abc\nUSER 10001'}],
['DOC-002',{Dockerfile:'FROM alpine:latest\nUSER 10001'},{Dockerfile:'FROM alpine@sha256:abc\nUSER 10001'}],
['DOC-003',{Dockerfile:'FROM alpine@sha256:abc\nRUN chmod 777 /app\nUSER 10001'},{Dockerfile:'FROM alpine@sha256:abc\nRUN chmod 755 /app\nUSER 10001'}],
['DOC-004',{Dockerfile:'FROM alpine@sha256:abc\nARG API_TOKEN=Ab3dEf6hIj9Lm2Np5Qr8St1Vw4Xz\nUSER 10001'},{Dockerfile:'FROM alpine@sha256:abc\nRUN --mount=type=secret,id=token true\nUSER 10001'}],
['REP-001',{'README.md':'x'},{'SECURITY.md':'report privately'}],
['REP-002',{'.env':'MODE=dev'},{'.env.example':'MODE=dev'}],
['REP-003',{'README.md':'x'},{'.github/dependabot.yml':'version: 2'}],
['DEP-001',{'package.json':'{}'},{'package.json':'{}','bun.lock':'lock'}],
['DEP-002',{'package.json':'{"dependencies":{"x":"*"}}','bun.lock':'lock'},{'package.json':'{"dependencies":{"x":"1.2.3"}}','bun.lock':'lock'}],
['DEP-003',{'package.json':'{"dependencies":{"x":"http://example/x"}}','bun.lock':'lock'},{'package.json':'{"dependencies":{"x":"https://example/x"}}','bun.lock':'lock'}],
];
describe('all shipped rules',()=>{for(const[id,positive,negative]of cases){it(`${id} positive`,()=>expect(ids(positive)).toContain(id));it(`${id} negative`,()=>expect(ids(negative)).not.toContain(id))}});describe('invariants',()=>{it.each(['../x','/x','C:/x','a\\..\\x','x\0y'])('rejects unsafe path %s',x=>expect(()=>normalizeArchivePath(x)).toThrow());it('redacts complete candidates',()=>expect(redact('abcdefghijklmnopqrstuvwxyz')).toBe('abcd…wxyz'));it('is deterministic',()=>{const x=repo({Dockerfile:'FROM node:latest'});expect(analyzeRepository(x)).toEqual(analyzeRepository(x))});it('returns no more than five top fixes',()=>expect(analyzeRepository(repo(Object.assign({},...cases.map(([,x])=>x)))).topFixes.length).toBeLessThanOrEqual(5))});
;describe('export contract',()=>{const r=analyzeRepository(repo({'x.txt':'ghp_123456789012345678901234567890123456'}));it('markdown follows summary, remediation, evidence, and boundary hierarchy without raw tokens',()=>{const m=markdown(r);expect(m).toContain('# RepoRx security review');expect(m).toContain('## Top fixes');expect(m).toContain('Where: `x.txt:1`');expect(m).toContain('Location: `x.txt:1`');expect(m).toContain('#### Evidence');expect(m).toContain('#### Recommended change');expect(m).toContain('## Coverage and limitations');expect(m).toContain('SEC\\-002');expect(m).not.toContain('ghp_123456789012345678901234567890123456')})})
describe('adversarial markdown export',()=>{it('contains syntax safely and rejects unsafe or missing references',()=>{const base=analyzeRepository(repo({'x.txt':'ghp_123456789012345678901234567890123456'})),hostile={...base,repository:{...base.repository,name:'repo **bold** [link](javascript:alert(1))'},findings:[{...base.findings[0],title:'title **bold**',file:'path`tick.md',evidence:'line ``` break\n[click](javascript:alert(1))',explanation:'risk *emphasis*',remediation:'fix [now](javascript:alert(1))',references:[{title:'unsafe',organization:'bad',url:'javascript:alert(1)'}]},{...base.findings[1],references:[]}],topFixes:[]},m=markdown(hostile);expect(m).toContain('repo \\*\\*bold\\*\\*');expect(m).toContain('````text\nline ``` break');expect(m.match(/No trusted HTTPS reference supplied\./g)?.length).toBe(2);expect(m).not.toContain('[bad — unsafe](')})})
describe('registry contract',()=>{it('covers every shipped rule with info and explain',()=>{for(const[id]of cases){expect(ruleInfo(id)).toBeDefined();expect(EXPLAIN[id]).toBeDefined()}expect(RULE_COUNT).toBe(19);expect(ruleInfo('OSV-001')).toBeDefined();expect(EXPLAIN['OSV-001']).toBeDefined()});it('derives rulesEvaluated from registry',()=>expect(analyzeRepository(repo({'README.md':'x'})).summary.rulesEvaluated).toBe(RULE_COUNT))});
describe('coverage counts',()=>{
  it('separates analyzed, skipped, and ignored reasons',()=>{
    const reasons=[{reason:'binary file'},{reason:'ignored directory'},{reason:'nested archive not extracted'},{reason:'file exceeds 2 MiB limit'},{reason:'analyzed text budget exceeded'},{reason:'unreadable text'}];
    expect(coverageCounts(3,reasons)).toEqual({analyzed:3,skipped:4,ignored:2});
  });
});
describe('posture',()=>{const base={id:'x',ruleId:'X-000',category:'repository' as const,title:'t',evidence:'e',summary:'s',explanation:'s',impact:'i',remediation:'r',references:[]};const f=(over:Partial<Finding>):Finding=>({...base,severity:'low',confidence:'high',...over});const p=(fs:Partial<Finding>[])=>posture(fs.map(f));it('high-confidence critical forces Critical Attention',()=>expect(p([{severity:'critical'}]).label).toBe('Critical Attention'));it('low-confidence critical escalates to High Attention with honest reason',()=>{const r=p([{severity:'critical',confidence:'medium'}]);expect(r.label).toBe('High Attention');expect(r.reason).toContain('lacks high confidence')});it('high severity gives High Attention',()=>expect(p([{severity:'high'}]).label).toBe('High Attention'));it('medium-only gives Moderate Attention',()=>expect(p([{severity:'medium'}]).label).toBe('Moderate Attention'));it('low/info-only gives Low Attention without false claim',()=>{const r=p([{severity:'info'},{severity:'low',confidence:'medium'}]);expect(r.label).toBe('Low Attention');expect(r.reason).not.toContain('Only low or informational')});it('empty gives No High-Priority Findings with non-guarantee',()=>{const r=posture([]);expect(r.label).toBe('No High-Priority Findings');expect(r.reason).toContain('not a security guarantee')})});
describe('P2-D redaction and context',()=>{
  it('redactLine masks token, db url, and generic secret shapes', () => {
    expect(redactLine('token = ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456')).toBe('token = ghp_…3456');
    const db = redactLine('postgres://admin:s3cret@db.internal:5432/prod');
    expect(db).toContain('…'); expect(db).not.toContain('s3cret');
    const gen = redactLine('api_key = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"');
    expect(gen).toBe('api_…6789"');
    expect(gen).not.toContain('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(redactLine('const maxUpload = 5000;')).toBe('const maxUpload = 5000;');
  });

  it('redacts a secret crossing the context truncation boundary', () => {
    const token = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456';
    const text = `${'x'.repeat(220)} token = ${token}`;
    const rendered = extractContext(text, 1, 0).rows[0].text;
    expect(rendered.length).toBeLessThanOrEqual(240);
    expect(rendered).not.toContain(token.slice(0, 12));
    expect(rendered).toContain('ghp_…3456');
  });

  it('extractContext masks whole PEM blocks across lines', () => {
    const pem = ['before', '-----BEGIN RSA PRIVATE KEY-----', 'AbCdEf123456789AbCdEf123456789AbCd', 'MIIEpAIBAAKCAQEA7v8xMANYBASE64LINES', '-----END RSA PRIVATE KEY-----', 'after'].join('\n');
    const ctx = extractContext(pem, 2, 6);
    const joined = ctx.rows.map(r => r.text).join('\n');
    expect(joined).not.toContain('MIIEpA');
    expect(joined).not.toContain('BEGIN');
    expect(ctx.rows.some(r => r.text === '[redacted private key block]')).toBe(true);
    expect(ctx.rows.length).toBe(6);
  });

  it('extractContext preserves line numbering after multi-line PEM blocks', () => {
    const content = ['a1', '-----BEGIN PRIVATE KEY-----', 'k1', 'k2', '-----END PRIVATE KEY-----', 'a6', 'a7', 'a8'].join('\n');
    const ctx = extractContext(content, 7, 6);
    expect(ctx.rows.map(r => r.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(ctx.rows[5].text).toBe('a6');
    expect(ctx.rows[5].line).toBe(6);
  });

  it('extractContext bounds window and marks finding line by index', () => {
    const content = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n');
    const ctx = extractContext(content, 10, 6);
    expect(ctx.from).toBe(4); expect(ctx.rows.length).toBe(13);
    expect(ctx.rows[6].line).toBe(10); expect(ctx.rows[6].text).toBe('line 10');
  });
});
