import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1400,'height':900}); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(14000)
        await pg.screenshot(path='/home/user/atlas/t0.png')
        for k in ['coeur','oeil','main','pied','respiratoire','digestif','urogenital']:
            await pg.click(f'#tabs [data-tab={k}]'); await pg.wait_for_timeout(9000)
            await pg.screenshot(path=f'/home/user/atlas/t_{k}.png')
        await pg.mouse.click(760,450); await pg.wait_for_timeout(1500)
        print('info:',(await pg.inner_text('#info'))[:120].replace('\n',' | ') if await pg.is_visible('#info') else 'none')
        print('layers:',(await pg.inner_text('#layers')).replace('\n',' | ')[:200])
        await pg.click('#tabs [data-tab=corps]'); await pg.wait_for_timeout(3000); await pg.screenshot(path='/home/user/atlas/t_back.png')
        print(errs[:5]); await b.close()
asyncio.run(main())
