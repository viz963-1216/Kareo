"""Offline operator tool. Index only verified source names, never write to the site."""
import argparse, json, re, subprocess, tempfile, zipfile, os
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[2]
LIMIT = 32 * 1024**2


def member_name(info):
    if info.flag_bits & 0x800:
        return info.filename
    raw = info.filename.encode('cp437')
    for encoding in ('utf-8', 'cp950'):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return info.filename


def matches(row, name):
    stem = Path(name).stem
    if row['no']:
        num = re.search(r'[0-9]{7,}[A-Z]?', row['no'])
        return bool(num and re.search(r'(?<![0-9])'+num.group()+r'(?![0-9A-Z])', stem))
    # Require the actual attachment label. Never infer a missing attachment by order.
    clean = lambda s: re.sub(r'[\s_-]+', '', s)
    return clean(stem).endswith(clean(row['keyword']))


def read_text(data, suffix):
    def run(*args):
        return subprocess.run(args, check=True, timeout=100, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL).stdout.decode('utf8')
    with tempfile.TemporaryDirectory() as temp:
        src = Path(temp)/('source'+suffix)
        src.write_bytes(data)
        if suffix == '.pdf' and data.startswith(b'%PDF-'):
            info = run('pdfinfo', str(src))
            count = int(re.search(r'^Pages:\s+(\d+)', info, re.M)[1])
            if not 1 <= count <= 80:
                raise ValueError('Page limit')
            pages = []
            for i in range(1, count+1):
                span = ['-f', str(i), '-l', str(i)]
                page = run('pdftotext', *span, str(src), '-')
                if len(re.findall(r'[\u3400-\u9fff]',page)) < 30:
                    run('pdftoppm', *span, '-scale-to', '2300', '-singlefile',
                        '-png', str(src), str(Path(temp)/'page'))
                    page = run('tesseract', str(Path(temp)/'page.png'), 'stdout', '-l', 'chi_tra+eng')
                pages.append(page)
            return '\n\f\n'.join(pages)
        if suffix in ('.tiff','.tif','.png','.jpg','.jpeg'):
            return run('tesseract',str(src),'stdout','-l','chi_tra+eng')
        raise ValueError('Unsupported')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error('Keep unreviewed texts outside the repository')
    rows = json.loads((ROOT/'apps/web/src/regulations/letters.json').read_text('utf8'))['locations']
    pending, texts = [], {}
    for row in rows:
        url = row['document']
        if not url.endswith('.zip'):
            continue
        try:
            with zipfile.ZipFile(args.folder/unquote(url.split('/')[-1])) as archive:
                files = [m for m in archive.infolist() if not m.is_dir() and not m.filename.startswith('__MACOSX/') and matches(row,member_name(m))]
                if len(files)!=1 or not 0 < files[0].file_size <= LIMIT:
                    raise ValueError('No unique entry')
                with archive.open(files[0]) as stream:
                    raw = stream.read(LIMIT+1)
                if len(raw)!=files[0].file_size:
                    raise ValueError('Invalid member')
                text = read_text(raw, Path(files[0].filename).suffix.lower())
                if not text.strip():
                    raise ValueError('Empty text')
                texts[row['id']] = {'status':'NEEDS_REVIEW','source':url,'text':text}
        except (OSError,ValueError,TypeError,RuntimeError,zipfile.BadZipFile,subprocess.SubprocessError):
            pending.append(row['id'])
    with os.fdopen(os.open(args.output,os.O_CREAT|os.O_WRONLY|os.O_EXCL,0o600),'w',encoding='utf8') as out:
        json.dump({'pending':pending,'drafts':texts},out,ensure_ascii=False)
    print('Awaiting review:',len(texts),'Unresolved:',len(pending))


if __name__ == '__main__':
    main()
