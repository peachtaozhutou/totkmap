"""Prepare an edition-specific local bridge without changing MNG or its game data."""
import argparse, hashlib, fcntl, os, plistlib, re, shutil, subprocess as sp, sys, tempfile
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE/'out'
CACHE = Path.home()/'Library/Application Support/MacNativeGames/Builder/sources'
DEPS = Path.home()/'Library/Caches/MacNativeGames/deps'
VERSION = '1.4.3'
QUEST_REPO = (BASE.parents[1]/'王国之泪Switch1版本/tk2-static').resolve()
EDITION = {
    1: ('org.macnativegames.totk','TOTK','v143','联动启动NS1.app','local.zhuzaiou.kingdommap.game.ns1'),
    3: ('org.macnativegames.totk2.secondquest','TOTK2','tk2','联动启动第二探索.app','local.zhuzaiou.kingdommap.game.secondquest'),
    2: ('org.macnativegames.totk2','TOTK2','tk2','联动启动.app','local.zhuzaiou.kingdommap.game'),
}

def require(ok, msg):
    if not ok: raise ValueError(msg)

def metadata(app):
    return plistlib.loads((app/'Contents/Info.plist').read_bytes())

def inspect(game,n):
    app_id,exe,target,_,_=EDITION[n]
    info=metadata(game)
    require(info.get('CFBundleIdentifier')==app_id and info.get('CFBundleExecutable')==exe,
            '所选 App 与 Switch 版本不符，请按 ⌘O 重新选择。')
    require(info.get('CFBundleShortVersionString')==VERSION,'游戏版本变化，需要重新适配。目前支持 1.4.3。')
    require(re.fullmatch('[a-fA-F0-9]{7,40}',info.get('MNGSourceCommit','')), '缺少有效的 MNG 构建号。')
    require(os.access(game/'Contents/MacOS'/exe,os.X_OK) and
            (game/'Contents/Resources/totk/rewritten'/target/'main.patched.bin').is_file(),
            '游戏资源不完整，请先在 MNG 中完成构建。')
    if n==3:
        manifest=game/'Contents/Resources/totk/second-quest/manifest.tsv'
        require(manifest.is_file() and manifest.stat().st_size>0,'第二探索的模组清单缺失，请检查游戏 App。')
    return info

def source(info):
    rev=info['MNGSourceCommit'].lower()
    declared=Path(info.get('MNGSourceRepo','')).expanduser().resolve()
    roots=[declared, BASE.parent/"MacNativeGames", BASE.parent/"mng-combined", QUEST_REPO]
    if info.get('CFBundleIdentifier')==EDITION[3][0]:
        roots.append((BASE.parent/'quest-src').resolve())
    if CACHE.is_dir():
        roots.extend(p.resolve() for p in CACHE.iterdir() if p.is_dir())
    for repo in dict.fromkeys(roots):
        if repo.parent==CACHE.resolve() and re.fullmatch('[0-9a-f]{64}',repo.name):
            marker=repo/'.mng-source-commit'
            if not marker.is_file(): continue
            actual=marker.read_text().strip()
        elif (repo==QUEST_REPO or
              (repo==BASE.parent/'quest-src' and info.get('CFBundleIdentifier')==EDITION[3][0]) or
              repo in {(BASE.parent/name).resolve() for name in ('mng-combined','MacNativeGames')}) and (repo/'.git').exists():
            actual=sp.check_output(['/usr/bin/git','-C',repo,'rev-parse','HEAD'],text=True).strip()
        else: continue
        if actual.lower().startswith(rev) and (repo/'games/totk/Makefile').is_file():
            return repo/'games/totk'
    raise ValueError(f'未找到与 {rev} 匹配的可信 MNG 源码。请保留启动器源码缓存，或用本机 MNG 重新生成游戏。')

def dependency(pattern,library):
    found=[p for p in DEPS.glob(pattern) if (p/'lib'/library).is_file()]
    require(found,'缺少 '+library+'，请先用 MNG 安装本机构建依赖。')
    return max(found,key=lambda p:p.stat().st_mtime)

def patch(work,file,old,new):
    path=work/file
    data=path.read_text()
    require(data.count(old)==1,'MNG 接口发生变化，需要适配 '+file)
    path.write_text(data.replace(old,new))

def compile_bridge(src,work,n,log):
    work.mkdir()
    for folder in ('runtime','app','third_party','zeldaVR','scripts'):
        shutil.copytree(src/folder,work/folder)
    shutil.copyfile(src/'Makefile',work/'Makefile')
    target='build/totk-native-'+EDITION[n][2]
    require(target+':' in (work/'Makefile').read_text(),'MNG 构建目标发生变化。')
    if n==1:
        hook='    runtime_survey_init(m);'
        patch(work,'runtime/game_patches_v143.c',hook,hook+'''
    extern void runtime_player_init(Module *);
    extern void map_start(uintptr_t);
    runtime_player_init(m);
    if (!strcmp(m->name,"main")) map_start((uintptr_t)m->base);''')
    else:
        hook='    tk2_patches(m);'
        patch(work,'runtime/game_patches_ns2.c',hook,hook+'''
    extern void map_start(uintptr_t);
    if (!strcmp(m->name,"main")) map_start((uintptr_t)m->base);''')
    patch(work,'app/launcher.m','[NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"totk"]',
          '[(getenv("KINGDOM_GAME_APP") ? @(getenv("KINGDOM_GAME_APP")) : [NSBundle.mainBundle objectForInfoDictionaryKey:@"MapGamePath"]) stringByAppendingPathComponent:@"Contents/Resources/totk"]')
    if n==3:
        # The separate bridge has its own identifier. Preserve the quest launcher branch.
        patch(work,'app/launcher.m','BOOL quest = [NSBundle.mainBundle.bundleIdentifier isEqualToString:@"org.macnativegames.totk2.secondquest"];',
              'BOOL quest = YES;')
        patch(work,'app/launcher.m','if (quest) mods = [root stringByAppendingPathComponent:@"second-quest"];',
              'if (quest) mods = [([NSBundle.mainBundle objectForInfoDictionaryKey:@"MapQuestMerge"] ? NSBundle.mainBundle.resourcePath : root) stringByAppendingPathComponent:@"second-quest"];')
        launcher=(work/'app/launcher.m').read_text()
        for required in ('@"SecondQuest"','@"second-quest"','if (quest) setenv("TOTK_CLOUD_SAVE_DIR", "0", 1)'):
            require(required in launcher,'第二探索的独立存档或模组接口已变化，停止构建。')
    for file,header in [('services','dragons'),('world_survey','map_sender')]:
        with (work/f'runtime/{file}.c').open('a') as f:
            if n==1: f.write('\n#define KINGDOM_NS1 1\n')
            f.write('\n#include "'+str(BASE/'Bridge'/f'{header}.h')+'"\n')
    import rails
    rails.generate()
    args=['/usr/bin/make','-j6','-o','runtime/botw_pchtxt_sites.h',target,
          'OPUS_PREFIX='+str(dependency('opus-*','libopus.a')),
          'VPX_PREFIX='+str(dependency('libvpx-*','libvpx.a'))]
    sp.run(args,cwd=work,env=dict(os.environ,CLANG_MODULE_CACHE_PATH=str(OUT/'modules')),
           stdout=log,stderr=sp.STDOUT,check=True,timeout=900)
    return work/target

def verify(app,game,info,n,log):
    _,exe,_,_,bundle_id=EDITION[n]
    b=metadata(app)
    require(b.get('CFBundleIdentifier')==bundle_id and b.get('CFBundleExecutable')==exe
            and b.get('MapBaseCommit')==info['MNGSourceCommit']
            and b.get('CFBundleShortVersionString')==VERSION,'联动入口版本不匹配。')
    sp.run(['/usr/bin/codesign','--verify','--strict',app],check=True,stdout=log,stderr=log,timeout=30)
    sp.run([app/'Contents/MacOS'/exe,'--check'],env=dict(os.environ,KINGDOM_GAME_APP=str(game)),
           check=True,stdout=log,stderr=log,timeout=60)

def install(stage,installed):
    backup=None
    if installed.exists():
        backup=Path(tempfile.mkdtemp(prefix='backup-',dir=installed.parent))/installed.name
        installed.rename(backup)
    try: stage.rename(installed)
    except BaseException:
        if backup: backup.rename(installed)
        raise

def game_icon(game,info):
    name=info.get('CFBundleIconFile','')
    require(isinstance(name,str) and name and Path(name).name==name,'游戏图标名称无效。')
    resources=game/'Contents/Resources'
    icon=resources/(name if name.endswith('.icns') else name+'.icns')
    require(icon.is_file() and icon.resolve().parent==resources.resolve(),'找不到游戏图标。')
    return icon

def quest_conflict(game):
    """Detect two independent patches of the same stock archive."""
    root=game/'Contents/Resources/totk'
    base=root/'extracted/tk2/romfs-patches/manifest.tsv'
    if not base.is_file(): return None
    name='UI/LayoutArchive/Common.Product.140.Nin_Ounce_NVN2.blarc.zs'
    mod=root/'second-quest/manifest.tsv'
    def entry(path):
        return next((r.split('\t') for r in path.read_text().splitlines() if r.startswith(name+'\t')),None)
    a,b=entry(base),entry(mod)
    if not a or not b or b[3]==a[2]: return None
    require(b[3]==a[3],'第二探索 UI 补丁与游戏底包不匹配。')
    return name,hashlib.sha256(base.read_bytes()+b'\0'+mod.read_bytes()).hexdigest()

def merge_quest(game,info,target,name,log):
    # Operate only on the staged bridge. MNG checks both archives against stock
    # and rejects conflicting edits to the same member.
    root=game/'Contents/Resources/totk'
    mod=root/'second-quest'
    romfs=root/'extracted/tk2/romfs'
    require(sys.version_info>=(3,14),'合并第二探索界面补丁需要 Python 3.14。')
    sys.path.insert(0,str(source(info)/'scripts'))
    try:
        import make_mod_manifest as m
        merge_archive(m,romfs,mod,target,name,log)
    except ImportError as error:
        raise ValueError('MNG 合并工具不完整：'+str(error)) from error
    finally:
        sys.path.pop(0)

def merge_archive(m,romfs,mod,target,name,log):
    shutil.copytree(mod,target)
    manifest=target/'manifest.tsv'
    rows=manifest.read_text().splitlines()
    i=next(i for i,line in enumerate(rows) if line.startswith(name+'\t'))
    archive=target/name
    require(hashlib.sha256(archive.read_bytes()).hexdigest()==rows[i].split('\t')[2],
            '第二探索 UI 文件与模组清单不匹配。')
    index=m.read_index(romfs/'runtime-index.bin',image_size=m.image_file(romfs).stat().st_size)
    folder,patches=m.build_patches(romfs)
    require(m.merge_build_patch(target,name,romfs,index,folder,patches[name]),'未生成合并后的界面文件。')
    data=archive.read_bytes()
    rows[i]='\t'.join((name,str(len(data)),hashlib.sha256(data).hexdigest(),patches[name]))
    manifest.write_text('\n'.join(rows)+'\n')
    print('Merged Second Quest UI with the MNG overlay:',name,file=log)

def blueprint_tools(info,n):
    # Only the two paths required by settings_blueprints.h, not Launcher update metadata.
    return {key:info[key] for key in ('MNGBuildPython','MNGSourceRepo') if n==3 and info.get(key)}

def prepare(game,n,force,log):
    info=inspect(game,n)
    _,exe,_,name,identifier=EDITION[n]
    installed=OUT/name
    merge=quest_conflict(game) if n==3 else None
    binary=None
    if not force and installed.is_dir():
        try:
            if n==3:
                require(metadata(installed).get('MapQuestMerge')==(merge[1] if merge else None),
                        '第二探索补丁变化，需要重新适配。')
            verify(installed,game,info,n,log)
            icon=game_icon(game,info)
            current=installed/'Contents/Resources/Game.icns'
            installed_info=metadata(installed)
            if (blueprint_tools(installed_info,n)==blueprint_tools(info,n)
                    and installed_info.get('CFBundleIconFile')=='Game' and current.is_file()
                    and current.read_bytes()==icon.read_bytes()):
                return '匹配成功'
            # Repackage an already verified executable without requiring MNG sources.
            binary=installed/'Contents/MacOS'/exe
        except (ValueError,OSError,sp.SubprocessError,plistlib.InvalidFileException):
            pass
    cleanup = {'ignore_cleanup_errors': True} if sys.version_info >= (3, 10) else {}
    with tempfile.TemporaryDirectory(prefix='.build-',dir=OUT,**cleanup) as tmp:
        folder=Path(tmp)
        if binary is None:
            src=source(info)
            print('Switch',n,info['MNGSourceCommit'],src,file=log,flush=True)
            binary=compile_bridge(src,folder/'src',n,log)
        stage=folder/name
        dest=stage/'Contents'
        for sub in ['MacOS','Resources']: (dest/sub).mkdir(parents=True)
        shutil.copy(binary,dest/'MacOS'/exe)
        shutil.copyfile(game_icon(game,info),dest/'Resources/Game.icns')
        b={k:v for k,v in info.items() if not k.startswith('MNG')}
        b.update(blueprint_tools(info,n))
        b.update(CFBundleIdentifier=identifier,CFBundleName=name[:-4],CFBundleDisplayName=name[:-4],
                 MapBaseCommit=info['MNGSourceCommit'],MapGamePath=str(game),CFBundleIconFile='Game')
        if merge:
            merge_quest(game,info,dest/'Resources/second-quest',merge[0],log)
            require(quest_conflict(game)==merge,'构建期间第二探索资源发生变化，请重试。')
            b['MapQuestMerge']=merge[1]
        (dest/'Info.plist').write_bytes(plistlib.dumps(b))
        sp.run(['/usr/bin/codesign','--force','--sign','-',stage],check=True,stdout=log,stderr=log)
        verify(stage,game,info,n,log)
        require(inspect(game,n)==info,'构建期间游戏已更新，请重试。')
        install(stage,installed)
    return '已重建并验证'

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('edition',type=int,choices=EDITION)
    parser.add_argument('game',type=Path)
    parser.add_argument('--force',action='store_true')
    args=parser.parse_args()
    OUT.mkdir(exist_ok=True)
    try:
        with (OUT/'bridge.lock').open('a') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            with (OUT/f'bridge-{args.edition}.log').open('a') as log:
                print(prepare(args.game.resolve(),args.edition,args.force,log))
    except BlockingIOError: sys.exit('已有入口正在构建，请稍后重试。')
    except (ValueError,OSError,sp.SubprocessError,plistlib.InvalidFileException) as e:
        if isinstance(e,sp.SubprocessError): sys.exit('编译、签名或游戏检查失败，详见构建日志。')
        sys.exit(str(e))

if __name__=='__main__': main()
