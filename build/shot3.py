import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1400,'height':900})
        logs=[]; pg.on('pageerror',lambda e: logs.append('ERR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(16000)
        await pg.screenshot(path='/home/user/atlas/f1.png')
        await pg.evaluate("""()=>{const ks=[...document.querySelectorAll('#layers input[type=checkbox]')].map(c=>c.dataset.k); for(const k of ks){const c=document.querySelector(`#layers input[data-k="${k}"]`); if((k==='coeur')!==c.checked) c.click();}}""")
        await pg.wait_for_timeout(2500); await pg.screenshot(path='/home/user/atlas/f2.png')
        await pg.mouse.click(850,450); await pg.wait_for_timeout(2500); await pg.screenshot(path='/home/user/atlas/f3.png')
        print(logs); await b.close()
asyncio.run(main())
