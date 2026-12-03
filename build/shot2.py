import asyncio,sys
from playwright.async_api import async_playwright
async def run(url,prefix,wait):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1400,'height':900})
        logs=[]; pg.on('pageerror',lambda e: logs.append('ERR '+str(e))); pg.on('console',lambda m: m.type=='error' and logs.append(m.text))
        await pg.goto(url); await pg.wait_for_timeout(wait)
        await pg.fill('#q','femur'); await pg.wait_for_timeout(500)
        await pg.click('#res button'); await pg.wait_for_timeout(3000)
        await pg.screenshot(path=f'/home/user/atlas/{prefix}_fr.png')
        await pg.click('.langs button[data-lang="en"]'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'/home/user/atlas/{prefix}_en.png')
        print(prefix,logs[:10]); await b.close()
asyncio.run(run(sys.argv[1],sys.argv[2],int(sys.argv[3])))
