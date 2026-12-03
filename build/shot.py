import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1400,'height':900})
        logs=[]; pg.on('console',lambda m: logs.append(m.type+': '+m.text)); pg.on('pageerror',lambda e: logs.append('ERR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(int(sys.argv[1]) if len(sys.argv)>1 else 20000)
        await pg.screenshot(path='/home/user/atlas/shot1.png')
        await pg.fill('#q','femur'); await pg.wait_for_timeout(500)
        await pg.click('#res button'); await pg.wait_for_timeout(4000)
        await pg.screenshot(path='/home/user/atlas/shot2.png')
        await pg.click('#presets button[data-p="Muscles"]'); await pg.wait_for_timeout(25000)
        await pg.mouse.click(700,450); await pg.wait_for_timeout(3000)
        await pg.screenshot(path='/home/user/atlas/shot3.png')
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main())
