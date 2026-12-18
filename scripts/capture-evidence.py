"""Copy a visually reviewed, newly created Windows PNG without modifying its original."""
from pathlib import Path
import datetime
import hashlib
import json
import re
import shutil
import struct
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
SOURCE = Path.home() / 'Pictures' / 'Screenshots'
TARGET = ROOT / 'evidence' / 'screenshots'
PENDING = ROOT / 'runtime' / 'pending-capture.json'
MANIFEST = TARGET / 'manifest.json'
utc = lambda value: datetime.datetime.fromtimestamp(value, datetime.timezone.utc).isoformat()

def describe(path):
    data = path.read_bytes()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('Expected an original PNG.')
    width, height = struct.unpack('>II', data[16:24])
    stat = path.stat()
    return dict(source=str(path), width=width, height=height, bytes=len(data),
                sha256=hashlib.sha256(data).hexdigest(),
                fileSavedAt=utc(stat.st_mtime),
                createdAt=utc(getattr(stat, 'st_birthtime', stat.st_ctime)))

command = sys.argv[1]
if command == 'begin':
    slug, description = sys.argv[2:4]
    if not re.fullmatch('[a-z0-9_]+', slug):
        raise ValueError('Use a descriptive lowercase filename.')
    numbers = [int(p.name[:3]) for p in TARGET.glob('[0-9][0-9][0-9]_*.png')]
    state = dict(started=time.time(), existing=[p.name for p in SOURCE.glob('*.png')],
                 file=f'{max(numbers, default=0)+1:03d}_{slug}.png', description=description,
                 procedure=sys.argv[4] if len(sys.argv)>4 else description,
                 requirements=sys.argv[5].split(',') if len(sys.argv)>5 else [],
                 evidenceClass=sys.argv[6] if len(sys.argv)>6 else 'new_demonstration')
    PENDING.write_text(json.dumps(state, indent=2), encoding='utf-8')
    print(json.dumps(dict(file=state['file'], startedAt=utc(state['started']))))
elif command in {'scan', 'commit'}:
    state = json.loads(PENDING.read_text(encoding='utf-8'))
    candidates = [p for p in SOURCE.glob('*.png') if p.name not in state['existing']
                  and p.stat().st_mtime >= state['started'] - 1
                  and getattr(p.stat(), 'st_birthtime', p.stat().st_ctime) >= state['started'] - 1]
    if command == 'scan':
        print(json.dumps([describe(p) for p in sorted(candidates, key=lambda p:p.stat().st_mtime)], indent=2))
    else:
        source = Path(sys.argv[2]).resolve()
        if source not in [p.resolve() for p in candidates]:
            raise ValueError('The selected PNG is not new for this procedure.')
        info = describe(source)
        if (info['width'], info['height']) != (1920,1080):
            raise ValueError('Expected a native 1920x1080 capture; do not resize it.')
        destination = TARGET / state['file']
        if destination.exists():
            raise FileExistsError('Existing evidence must never be overwritten.')
        shutil.copy2(source, destination)
        assert hashlib.sha256(destination.read_bytes()).hexdigest() == info['sha256']
        info.update(file=destination.name, description=state['description'],
                    procedure=state.get('procedure',state['description']),
                    requirements=state.get('requirements',[]),
                    evidenceClass=state.get('evidenceClass','new_demonstration'),
                    capturedAt=info['createdAt'],
                    explanation=sys.argv[3], verificationType=sys.argv[4],
                    recordedAt=utc(time.time()), useInReport=True, originalPreserved=True,
                    captureMethod='Windows+PrintScreen; original PNG copied byte-for-byte; no editing.')
        manifest = json.loads(MANIFEST.read_text(encoding='utf-8-sig'))
        manifest['files'].append(info)
        manifest.update(recordedAt=info['recordedAt'], originals=len(manifest['files']),
                        reportReady=sum(x.get('useInReport',False) for x in manifest['files']),
                        totalBytes=sum(x['bytes'] for x in manifest['files']))
        MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2),encoding='utf-8')
        with (ROOT/'evidence/bitacora.md').open('a',encoding='utf-8') as log:
            log.write('\n## '+info['recordedAt']+' — '+destination.name+'\n\n'+state['description']+
                      '\n\n'+info['explanation']+'\n\nOriginal preserved at '+str(source)+
                      '; PNG1920x1080; identical SHA256 '+info['sha256']+'.\n')
        print(json.dumps(info))
else:
    raise ValueError('Use begin, scan or commit.')
