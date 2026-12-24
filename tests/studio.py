"""Run python tests/studio.py with Playwright and Chromium. No network or audio."""
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def serve(route):
    url = route.request.url
    path = (root / url.removeprefix('https://studio.test/')).resolve()
    if url.startswith('https://studio.test/') and root in path.parents and path.is_file():
        route.fulfill(path=path)
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'), args=['--mute-audio'])
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', serve)
    page.add_init_script("""
        AudioScheduledSourceNode.prototype.start = AudioScheduledSourceNode.prototype.stop = () => {};
        window.messages = [];
        window.alert = text => messages.push(text);
        window.confirm = () => true;
        window.prompt = () => 'A &amp; <take>';
        window.key = 'groove_studio_user_patches_v1';
    """)
    page.goto('https://studio.test/index.html')
    run = page.evaluate
    run("""() => {
        $('bpm').value = 132;
        toggleDrumStep(0, 0);
        toggleBassFlag('sld', 0);
        changePolyLen(0, 9);
        $('savePatchBtn').click();
    }""")
    assert run("$('userPatchSelect').value === prompt()")
    page.reload()
    page.select_option('#userPatchSelect', value='A &amp; <take>')
    assert run("""() => {
        const saved = JSON.parse(localStorage[key])[prompt()];
        return $('bpmVal').textContent === '132' && POLY_LANES[0].len === 9 &&
            bassSld[0] === saved.bassSld[0] && laneState[0].steps[0] === saved.laneState[0].steps[0];
    }""")
    assert run("""() => {
        const data = JSON.parse(localStorage[key]);
        const patch = data[prompt()];
        const original = localStorage[key];
        bassAcc[0] = 8;
        $('savePatchBtn').click();
        if (messages.length !== 1 || localStorage[key] !== original) return false;
        messages.length = 0;
        bassAcc[0] = patch.bassAcc[0];
        for (const len of [3, 5, 7, 9, 11, 13, 15]) {
            const lane = patch.polyLanes[0];
            lane.len = len;
            lane.steps = Array.from({length: len}, (_, i) => i % 2);
            lane.scale = [0, 127];
            localStorage[key] = JSON.stringify(data);
            $('userPatchSelect').onchange();
            if (messages.length || POLY_LANES[0].len !== len ||
                POLY_LANES[0].scale.join() !== '0,127' ||
                POLY_LANES[0].steps.join() !== lane.steps.join()) return false;
        }
        Object.assign(patch, JSON.parse(original)[prompt()]);
        const snapshot = () => JSON.stringify([laneState, bassSteps, bassAcc, bassSld, POLY_LANES,
            $('bpm').value, $('bpmVal').textContent, last303Freq]);
        $('bpm').value = 120;
        last303Freq = 123;
        const before = snapshot();
        const invalidLengths = [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 17, 100000];
        const invalidSteps = [-1, 2, 0.5, '1', true];
        const boundaries = [
            ...invalidLengths.map(len => () => {
                patch.polyLanes[0].len = len;
                patch.polyLanes[0].steps = Array(len).fill(0);
            }),
            ...[-1, 128, 60.5, '60', null].map(note => () => patch.polyLanes[1].scale[0] = note),
            ...invalidSteps.map(v => () => patch.polyLanes[2].steps[0] = v),
            ...invalidSteps.map(v => () => patch.laneState[0].steps[0] = v),
            () => patch.polyLanes[0].len = '9',
            () => patch.polyLanes[0].steps.pop(),
        ];
        for (const change of [...boundaries,
                              () => patch.polyLanes[0].name = 'Unexpected label',
                              () => patch.polyLanes[1].color = 'unexpected-class',
                              () => patch.polyLanes[2].extra = 'unexpected',
                              () => patch.polyLanes[0].mute = 'false',
                              () => patch.polyLanes[1].solo = 1,
                              () => patch.bassSld[1] = 9, () => patch.bassAcc[0] = 2,
                              () => patch.polyLanes[0].sound = 'unknown']) {
            change();
            localStorage[key] = JSON.stringify(data);
            $('userPatchSelect').value = prompt();
            $('userPatchSelect').onchange();
            if (messages.length !== 1 || $('userPatchSelect').value) return false;
            if (snapshot() !== before || localStorage[key] !== JSON.stringify(data)) return false;
            messages.length = 0;
            Object.assign(patch, JSON.parse(original)[prompt()]);
        }
        $('userPatchSelect').value = prompt();
        delete patch.polyLanes[0].scale;
        localStorage[key] = JSON.stringify(data);
        $('bpm').value = 120;
        $('userPatchSelect').onchange();
        return messages.length === 1 && $('bpm').value === '120';
    }""")
    run("localStorage[key] = '{'; $('savePatchBtn').click()")
    assert run("localStorage[key] === '{' && messages.length === 2")
    run("localStorage.removeItem(key); $('savePatchBtn').click(); $('delPatchBtn').click()")
    assert run("localStorage[key] === '{}' && $('userPatchSelect').options.length === 1")
    run("Storage.prototype.setItem = () => { throw Error('quota') }; $('savePatchBtn').click()")
    assert run("messages.length === 3 && $('userPatchSelect').value === ''")
    assert run("""async () => {
        const play = $('playBtn');
        ctx = {state:'suspended', resume: async () => { throw Error('blocked'); }};
        await play.onclick();
        if (playing || messages.length !== 4) return false;
        let release, calls = 0;
        ctx.resume = () => new Promise(resolve => { calls++; release = resolve; });
        const pending = play.onclick();
        play.onclick();
        ctx.state = 'running';
        release();
        await pending;
        if (calls !== 1 || !playing || play.textContent !== 'Stop') return false;
        const old = timer;
        $('bpm').oninput();
        if (timer === old) return false;
        step = 18; bar = 1; last303Freq = 123;
        ctx.state = 'suspended';
        await play.onclick();
        return calls === 1 && !playing && !step && !bar && last303Freq === null &&
            play.textContent === 'Play';
    }""")
    assert not errors, errors
    browser.close()
    print('Studio patch and transport checks passed')
