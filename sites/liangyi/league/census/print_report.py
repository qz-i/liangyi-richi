"""Export the offline, self-contained report to a searchable, bookmarked A4 PDF."""
from pathlib import Path
import sys, shutil, tempfile, json, os
from playwright.sync_api import sync_playwright
import fitz

def export(root):
    root = Path(root).resolve()
    errors = []
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'), args=['--no-sandbox'])
        page = browser.new_page(viewport={'width':1280,'height':900}, locale='zh-CN')
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content((root/'league.html').read_text(encoding='utf-8'),wait_until='load')
        if errors: raise ValueError(errors)
        page.emulate_media(media='print')
        page.evaluate('window.preparePrint()')
        page.evaluate('document.fonts.ready')
        page.evaluate('window.preparePrint()')
        pages=page.evaluate("""()=>Array.from(document.querySelectorAll('#monograph .leaf'),(p,i)=>{
            const a=p.querySelector('.article'), foot=p.querySelector('.folio'), box=p.getBoundingClientRect();
            const b=foot.getBoundingClientRect(), height=+parseFloat(getComputedStyle(p).paddingBottom);
            const problems=[...a.querySelectorAll('table,.number strong,div.rack')].filter(t=>{
                const r=t.getBoundingClientRect(),n=t.closest('.number');
                return r.right>box.right-38 || (n&&r.right>n.getBoundingClientRect().right-2);
            }).map(t=>t.innerText.slice(0,30));
            return {n:i+1,title:p.dataset.pageTitle,zoom:+a.style.zoom,space:Math.round(b.top-a.getBoundingClientRect().bottom),
                over:Math.round(b.bottom-box.bottom+height),width:p.scrollWidth-p.clientWidth,problems,
                missing:/undefined|NaN|Infinity|\\[object Object\\]/.test(p.innerText)};
        })""")
        for v in pages:
            print(v['n'],v['title'],'zoom %.3f'%v['zoom'],'gap',v['space'],'overflow',v['over'],v['width'],v['problems'], 'invalid' if v['missing'] else '')
        if errors: raise ValueError(errors)
        assert len(pages)>10
        raw=Path(tmp)/'book.pdf'
        page.pdf(path=raw,prefer_css_page_size=True,display_header_footer=False,print_background=True,scale=1,tagged=True)
        browser.close()
        if errors: raise ValueError(errors)
        doc=fitz.open(raw)
        assert len(doc)==len(pages),(len(doc),len(pages))
        for page,descriptor in zip(doc,pages):
            txt=''.join(page.get_text().split())
            assert len(txt)>60 and '两仪立直' in txt, (descriptor['n'],txt[:120])
        doc.set_toc([[1,v['title'],v['n']] for v in pages])
        doc.set_metadata({**doc.metadata, 'title':'六役同和，需要等多久？ | 两仪立直联赛研究','author':'两仪立直','subject':'客风雀头 0 符的四人南场，24 个程序的完整联赛、役种与和牌研究'})
        doc.save(root/'League.pdf',garbage=4,deflate=True)
        print('PDF',len(doc),'pages,',sum(len(p.get_links()) for p in doc),'links,',(root/'League.pdf').stat().st_size,'bytes')
        doc.close()
        assert all(x['over']<=1 and x['width']<=1 and not x['problems'] and not x['missing'] for x in pages), 'Review layout warnings'
if __name__=='__main__': export(sys.argv[1])
