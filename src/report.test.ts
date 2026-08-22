import{describe,expect,it}from'bun:test';import{analyzeRepository}from'./core';import{htmlReport}from'./report';import type{Repository}from'./types';
const repo=(files:Record<string,string>):Repository=>({name:'fixture<svg onload=alert(1)>',source:'zip',files:Object.entries(files).map(([path,content])=>({path,content,size:content.length,kind:'text'})),stats:{discovered:Object.keys(files).length},skipped:[],partial:false});
const result=analyzeRepository(repo({
  'Dockerfile':'FROM node:latest\nUSER node\n',
  'x.txt':'token = ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456',
  '.github/workflows/ci.yml':'name: ci\non: push\njobs:\n  build:\n    steps:\n      - uses: actions/checkout@v4\n'
}));
const TOKEN='ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456';


describe('HTML report export',()=>{
  const html=htmlReport(result);
  it('is standalone offline with no script tags',()=>{expect(html.startsWith('<!doctype html>')).toBe(true);expect(html).not.toContain('<script')});
  it('escapes repository-derived text including injected payloads',()=>{expect(html).not.toContain('fixture<svg');expect(html).toContain('&lt;svg')});
  it('preserves scanner redaction and never contains raw tokens',()=>{expect(html).not.toContain(TOKEN);expect(html).toContain('ghp_…3456')});
  it('matches result hierarchy, counts, and coverage boundaries',()=>{
    expect(html).toContain('<h2 id="fixes-h">Top fixes</h2>');
    expect(html).toContain('<h2 id="findings-h">Findings</h2>');
    expect(html).toContain('<h2 id="coverage-h">Coverage and limitations</h2>');
    expect(html).toContain(`${result.summary.rulesEvaluated} rules evaluated`);
    expect(html).toContain(`${result.stats.discovered} files discovered`);
    expect(html).toContain('Static inspection only');
    expect((html.match(/class="finding"/g)??[]).length).toBe(result.findings.length);
    expect((html.match(/class="fix-number"/g)??[]).length).toBe(result.topFixes.length);
    const withSkip={...result,summary:{...result.summary,skipped:[{path:'ignored.bin',reason:'binary file'}]},stats:{...result.stats,skipped:99}};
    expect(htmlReport(withSkip)).toContain('1 skipped');
  });
  it('renders external engine coverage status and reason',()=>{const html=htmlReport({...result,summary:{...result.summary,coverage:[{engine:'osv',status:'failed',reason:'deadline'}]}});expect(html).toContain('OSV — failed');expect(html).toContain('deadline')});
  it('contains adversarial text and rejects unsafe or missing references',()=>{
    const hostile={...result,repository:{...result.repository,name:'repo **bold** [link](javascript:alert(1))'},findings:[{...result.findings[0],title:'title **bold**',file:'path`tick.md',evidence:'line ``` break\n[click](javascript:alert(1))',explanation:'risk *emphasis*',remediation:'fix [now](javascript:alert(1))',references:[{title:'unsafe',organization:'bad',url:'javascript:alert(1)'}]},{...result.findings[1],references:[]}],topFixes:[]};
    const html=htmlReport(hostile);
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('No trusted HTTPS reference supplied.');
    expect(html).toContain('line ``` break');
  });
});

