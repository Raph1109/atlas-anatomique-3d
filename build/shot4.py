import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1400,'height':900})
        logs=[]; pg.on('pageerror',lambda e: logs.append('ERR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(16000)
        for term in ['sciatique','rétine','radius']:
            await pg.fill('#q',term); await pg.wait_for_timeout(600)
            await pg.locator('#res > *').first.click(); await pg.wait_for_timeout(1500)
            print(term,'→',(await pg.inner_text('#def'))[:260].replace('\n',' | '))
        await pg.screenshot(path='/home/user/atlas/f4.png')
        print(logs); await b.close()
asyncio.run(main())
