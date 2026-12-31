"""Keep one rollback bundle per Mac build tree, only after a successful install."""
from pathlib import Path
import plistlib, re, shutil, subprocess, tempfile

BUNDLE = 'local.zhuzaiou.kingdommap'

def is_map(path):
    if path.is_symlink() or not path.is_dir():
        return False
    try:
        info=plistlib.loads((path/'Contents/Info.plist').read_bytes())
        return info.get('CFBundleIdentifier')==BUNDLE and info.get('CFBundleExecutable')=='KingdomMap'
    except (OSError, ValueError, plistlib.InvalidFileException):
        return False

def verified(path):
    return is_map(path) and subprocess.run(['codesign','--verify','--strict',path],
                                           stderr=subprocess.DEVNULL).returncode==0

def prune_updates(out):
    # Old builders rotated out/previous into tmpXXXXXXXX/previous. Older
    # manual installs used before-<release>-XXXXXXXX/previous for the same bundle.
    if not verified(out/'previous'):
        return
    for folder in out.iterdir():
        if not re.fullmatch(r'(?:tmp|before-[a-z0-9]+-)[a-z0-9_]{8}',folder.name):
            continue
        bundle=folder/'previous'
        if folder.is_symlink() or not verified(bundle):
            continue
        try:
            shutil.rmtree(bundle)
            if not any(folder.iterdir()): folder.rmdir()
        except OSError as e:
            print('未清理旧地图备份',e)

def install(stage, app, out):
    stage,app,out=map(Path,(stage,app,out))
    previous=out/'previous'
    if not verified(stage):
        raise ValueError('新版签名或应用标识不正确')
    if app.exists():
        if not verified(app) or (previous.exists() and not is_map(previous)):
            raise ValueError('现有应用或备份无法验证，已保留原文件')
        older=None
        if previous.exists():
            older=Path(tempfile.mkdtemp(dir=out))/'previous'
            previous.rename(older)
        try:
            app.rename(previous)
            try:
                stage.rename(app)
            except OSError:
                previous.rename(app)
                raise
        except OSError:
            if older and not previous.exists(): older.rename(previous)
            raise
    else:
        stage.rename(app)
    prune_updates(out)
