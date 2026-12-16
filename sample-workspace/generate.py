"""Re-create the checked-in, portable Ember examples (Python 3, standard library only)."""
import hashlib
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent / 'projects'
STAMP = '2026-05-14T10:24:00.000Z'


def js(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + '\n'


def project(pid, title, description):
    folder = ROOT / pid
    (folder / 'artifacts').mkdir(parents=True, exist_ok=True)
    (folder / 'files').mkdir(exist_ok=True)
    (folder / 'project.json').write_text(js(dict(id=pid, title=title, description=description, createdAt=STAMP)), encoding='utf8')


def doc(pid, id, title, parent=None, kind='note', order=0, status='draft', revision=1, labels=(), links=(), summary='', body='', assets=()):
    fields = dict(id=id, projectId=pid, parentId=parent, kind=kind, title=title, labels=labels, status=status, revision=revision, links=links, updatedAt=STAMP, order=order)
    if summary:
        fields['summary'] = summary
    body = f'# {title}\n\n{body.strip()}\n'
    head = '\n'.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in fields.items())
    if assets:
        head += '\nassets: ' + json.dumps(assets, ensure_ascii=False)
    (ROOT / pid / 'artifacts' / f'{id}.md').write_text(f'---\n{head}\n---\n\n{body}', encoding='utf8')


ATLAS = 'atlas-platform'
project(ATLAS, 'Atlas Platform', 'An example workspace for a local-first background workflow engine.')
project('tide-toolkit', 'Tide Toolkit', 'A second example project for component and tooling notes.')


def asset(name, content, media):
    if isinstance(content, str):
        content = content.encode('utf8')
    id = hashlib.sha256(content).hexdigest()[:24]
    filename = id + '.' + name.rsplit('.', 1)[1].lower()
    (ROOT / ATLAS / 'files' / filename).write_bytes(content)
    return dict(id=id, name=name, file=filename, size=len(content), type=media)


def office(name, main, mime, parts, extra=()):
    ns = 'http://schemas.openxmlformats.org/package/2006/relationships'
    types = ''.join(f'<Override PartName="/{p}" ContentType="{t}"/>' for p, t in [(main, mime), *extra])
    files = {
        '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + types + '</Types>',
        '_rels/.rels': f'<Relationships xmlns="{ns}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="{main}"/></Relationships>',
        **parts,
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as w:
        for file, content in files.items():
            info = zipfile.ZipInfo(file, (2026, 5, 14, 10, 24, 0))
            w.writestr(info, content, compress_type=zipfile.ZIP_DEFLATED)
    return asset(name, buf.getvalue(), mime.split('.main+')[0])


svg = asset('Service topology.svg', '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 320"><defs><pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#303742"/></pattern></defs><rect width="640" height="320" rx="16" fill="#10151d"/><rect x="20" y="20" width="600" height="280" rx="12" fill="url(#grid)"/><g fill="#edf1f4" font-family="monospace"><text x="46" y="65" font-size="21">ATLAS / JOB LIFECYCLE</text><text x="46" y="90" font-size="11" fill="#a6adbb">HTTP request → job queue → durable result</text></g><g stroke="#e17239" fill="#241b19"><rect x="46" y="136" width="151" height="64" rx="10"/><rect x="244" y="136" width="151" height="64" rx="10"/><rect x="442" y="136" width="151" height="64" rx="10"/><path d="M197 168 H244 M395 168 H442" fill="none" stroke-width="2"/></g><g fill="#f6cfb6" font-family="monospace" font-size="13" text-anchor="middle"><text x="121" y="173">01 VALIDATE</text><text x="319" y="173">02 ENQUEUE</text><text x="517" y="173">03 PERSIST</text></g><text x="46" y="263" fill="#8890a0" font-family="monospace" font-size="11">PLATFORM ENGINEERING · REFERENCE DIAGRAM</text></svg>''', 'image/svg+xml')
csv = asset('Capacity worksheet.csv', 'Service,Baseline,Peak target,Unit\nAPI Gateway,120,350,requests/s\nWorker pool,6,18,replicas\nJob queue,1200,10000,pending jobs\nPostgreSQL,32,96,connections\n', 'text/csv')
word_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'
word = office('Launch notes.docx', 'word/document.xml', word_type, {
    'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Atlas launch notes</w:t></w:r></w:p><w:p><w:r><w:t>Verify worker retries, health checks, and zero failed database migrations before promoting the canary.</w:t></w:r></w:p></w:body></w:document>'})
base_rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
pkg_rel = 'http://schemas.openxmlformats.org/package/2006/relationships'
excel = office('Capacity model.xlsx', 'xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml', {
    'xl/workbook.xml': f'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{base_rel}"><sheets><sheet name="Capacity" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': f'<Relationships xmlns="{pkg_rel}"><Relationship Id="rId1" Type="{base_rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Component</t></is></c><c r="B1" t="inlineStr"><is><t>Peak capacity</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Gateway</t></is></c><c r="B2"><v>350</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Worker pool</t></is></c><c r="B3"><v>18</v></c></row></sheetData></worksheet>'}, [('xl/worksheets/sheet1.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml')])
pres_ns = 'http://schemas.openxmlformats.org/presentationml/2006/main'
ppt = office('Review deck.pptx','ppt/presentation.xml','application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml', {
    'ppt/presentation.xml': f'<p:presentation xmlns:p="{pres_ns}" xmlns:r="{base_rel}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels': f'<Relationships xmlns="{pkg_rel}"><Relationship Id="rId1" Type="{base_rel}/slide" Target="slides/slide1.xml"/></Relationships>',
    'ppt/slides/slide1.xml': f'<p:sld xmlns:p="{pres_ns}" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="457200"/><a:ext cx="7300000" cy="1200000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Atlas architecture review</a:t></a:r></a:p><a:p><a:r><a:t>Gateway, jobs, and storage</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'}, [('ppt/slides/slide1.xml','application/vnd.openxmlformats-officedocument.presentationml.slide+xml')])
stream = b'BT /F1 22 Tf 48 730 Td (Atlas rollout checklist) Tj 0 -38 Td /F1 12 Tf (Check gateway metrics, exercise retries, and verify database backups.) Tj ET'
objects = [b'<< /Type /Catalog /Pages 2 0 R >>',b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',f'<< /Length {len(stream)} >>\nstream\n'.encode()+stream+b'\nendstream']
raw, offsets = bytearray(b'%PDF-1.4\n'), [0]
for i, obj in enumerate(objects, 1):
    offsets.append(len(raw)); raw.extend(f'{i} 0 obj\n'.encode()+obj+b'\nendobj\n')
xref = len(raw)
raw.extend(f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode())
for offset in offsets[1:]: raw.extend(f'{offset:010} 00000 n \n'.encode())
raw.extend(f'trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
pdf = asset('Rollout checklist.pdf', bytes(raw), 'application/pdf')


doc(ATLAS,'overview','Overview',kind='folder',order=1,status='approved',body='Start with [[getting-started]] or review the [[project-roadmap]].')
doc(ATLAS,'getting-started','Getting Started','overview',order=1,status='approved',labels=('onboarding',),body='This sample project demonstrates linked Markdown. Explore the tree or open the [[system-architecture|system design]].\n\n- [x] Open a project\n- [ ] Create your first artifact')
doc(ATLAS,'project-roadmap','Project Roadmap','overview',order=2,status='approved',labels=('planning', 'v1'),links=('system-architecture',),body='## Milestones\n\n| Phase | Goal |\n| --- | --- |\n| 1 | Reliable job delivery |\n| 2 | Worker observability |\n| 3 | Multi-tenant scheduling |\n\nSee [[system-architecture#verification|the verification plan]] before rollout.')
doc(ATLAS,'design','Design',kind='folder',order=2,status='approved',body='Design records for the platform, from [[system-architecture]] to [[api-design]].')
doc(ATLAS,'system-architecture','System Architecture','design','design',order=1,status='in-review',revision=4,labels=('architecture','backend','v1'),links=('api-design','node:api-gateway','node:job-queue'),summary='Service boundaries, data flow, and infrastructure for the Atlas Platform.',body='''## Context

Atlas is a local-first workflow engine for scheduling and running background jobs. This document defines service boundaries and traces a job from request to completion.

## Architecture

Requests enter through the [[node:api-gateway|API Gateway]], which validates the payload and moves the work to a durable queue.

<!-- ember:architecture -->

## Trade-offs

| Decision | Rationale |
| --- | --- |
| Asynchronous execution | Keeps request latency independent of job duration. |
| Durable queue | Improves retry behavior at the cost of another dependency. |

## Goals / Non-Goals

- **Goal:** At-least-once delivery with observable job state.
- **Non-goal:** Exactly-once delivery across external systems.

## Open Questions

- [ ] Should job priorities be tenant-specific?

## Verification

- [x] Confirm payload validation at the gateway.
- [ ] Run a worker failure and retry drill.
- [ ] Compare results against the [[capacity-plan|capacity model]].
''')
doc(ATLAS,'api-design','API Design','design','spec',order=2,status='in-review',revision=2,labels=('backend','api'),links=('system-architecture#architecture',),body='''## Request lifecycle

Create a job with `POST /v1/jobs`. A successful request returns `202 Accepted` and the job ID.

```json
{"id": "job_207", "status": "queued"}
```

See [[system-architecture#architecture|architecture]] and [[authentication]].''')
doc(ATLAS,'authentication','Authentication','api-design','spec',order=1,labels=('security','api'),body='## Token handling\n\nUse short-lived tokens with explicit scopes. The [[node:api-gateway|gateway]] is the enforcement point.')
doc(ATLAS,'engineering','Engineering',kind='folder',order=3,body='Implementation notes and worker specifications.')
doc(ATLAS,'job-runner','Job Runner','engineering','spec',order=1,status='in-review',labels=('backend','workers'),links=('system-architecture','node:worker-pool'),body='## Retries\n\nRetry transient failures with exponential backoff. Record the final outcome in durable storage. See [[system-architecture#trade-offs]].')
doc(ATLAS,'operations','Operations',kind='folder',order=4,body='Runbooks, release notes, and operational checks.')
doc(ATLAS,'release-runbook','Release Runbook','operations','note',order=1,status='approved',labels=('ops','v1'),body='## Before deploying\n\n- [ ] Validate backups\n- [ ] Run load tests\n- [ ] Check error budget')
doc(ATLAS,'reference-files','Reference Files',kind='folder',order=5,body='Local diagrams, spreadsheets, slides, and supporting notes.')
doc(ATLAS,'capacity-plan','Capacity Plan','reference-files','office',order=1,labels=('planning','ops'),body='Use the attached worksheet and workbook to compare steady-state and peak demand.',assets=(csv,excel))
doc(ATLAS,'topology-export','Topology Export','reference-files','visual',order=2,labels=('architecture',),body='An offline SVG rendition of the high-level job lifecycle.',assets=(svg,))
doc(ATLAS,'release-materials','Release Materials','reference-files','office',order=3,labels=('ops',),body='An editable launch brief, review slides, and a printable checklist.',assets=(word,ppt,pdf))
doc('tide-toolkit','toolkit-overview','Toolkit Overview',status='approved',labels=('tooling',),body='Tide Toolkit demonstrates switching between local projects. Create a note or add an architecture node to get started.')


def node(id, title, kind, subtitle, x, y, labels, links):
    return dict(id=id,title=title,kind=kind,subtitle=subtitle,x=x,y=y,labels=labels,links=links)


def edge(id, source, target, label, labels, links=()):
    return dict(id=id,source=source,target=target,label=label,labels=labels,links=links)


nodes = [node('client','Client','client','Web & CLI',14,30,['entrypoint'],['getting-started']),node('api-gateway','API Gateway','service','Request routing',49,30,['http','platform'],['system-architecture#architecture','api-design']),node('job-queue','Job Queue','queue','Redis / Streams',84,30,['async','redis'],['system-architecture#trade-offs']),node('postgres','PostgreSQL','storage','State & metadata',49,77,['database'],['capacity-plan']),node('worker-pool','Worker Pool','worker','Background jobs',84,77,['runtime','async'],['job-runner'])]
edges = [edge('https-ingress','client','api-gateway','HTTPS',['transport'],['api-design']),edge('enqueue','api-gateway','job-queue','enqueue',['dataflow']),edge('persist','api-gateway','postgres','read / write',['storage']),edge('consume','job-queue','worker-pool','consume',['dataflow'])]
(ROOT / ATLAS / 'graph.json').write_text(js(dict(projectId=ATLAS,revision=3,updatedAt=STAMP,nodes=nodes,edges=edges)), encoding='utf8')
(ROOT / 'tide-toolkit' / 'graph.json').write_text(js(dict(projectId='tide-toolkit',revision=1,updatedAt=STAMP,nodes=[],edges=[])), encoding='utf8')
(ROOT / 'tide-toolkit' / 'files' / '.keep').write_text('', encoding='utf8')
