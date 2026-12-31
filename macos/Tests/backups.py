"""Exercise backup retention and failed installation with disposable files only."""
from pathlib import Path
import os, sys, tempfile
from unittest.mock import patch
sys.path[:0]=['.','Sources']
import service, update_backup as updates

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp).resolve()
    account=root/'3'/'player'
    files=[]
    for i in range(6):
        p=account/f'slot_{i%2}'/f'20261231-12345{i}-ab123456'/'progress.sav'
        p.parent.mkdir(parents=True)
        p.write_bytes(bytes([i]))
        os.utime(p,(100+i,100+i))
        files.append(p)
    for other in (root/'2'/'player',root/'3'/'other'):
        p=other/files[0].relative_to(account)
        p.parent.mkdir(parents=True)
        p.write_bytes(b'keep')
    manual=account/'slot_0/manual/progress.sav'
    manual.parent.mkdir()
    manual.write_bytes(b'keep')
    link=account/'slot_0/20260101-000000-12345678'
    link.symlink_to(manual.parent)
    service.pruneSaveBackups(files[-1])
    assert [p.exists() for p in files]==[False]*3+[True]*3
    assert link.is_symlink() and manual.read_bytes()==b'keep'
    assert all((a/files[0].relative_to(account)).exists() for a in (root/'2'/'player',root/'3'/'other'))

    out=root/'out'
    app=root/'map'
    def bundle(p,value):
        p.mkdir(parents=True)
        (p/'version').write_text(str(value))
        return p
    def valid(p):
        return (p/'version').is_file()
    out.mkdir()
    custom=bundle(out/'custom/previous',0)
    legacy=bundle(out/'before-320-12345678/previous',0)
    with patch.object(updates,'verified',valid),patch.object(updates,'is_map',valid):
        for n in range(3):
            updates.install(bundle(root/'stage',n),app,out)
        assert custom.exists() and not legacy.exists()
        assert list(out.glob('*/previous'))==[custom]
        stage=bundle(root/'stage',3)
        rename=Path.rename
        def fail(p,target):
            if p==stage: raise OSError('simulated rename failure')
            return rename(p,target)
        with patch.object(Path,'rename',fail):
            try: updates.install(stage,app,out)
            except OSError: pass
            else: raise AssertionError('expected failure')
        assert (app/'version').read_text()=='2'
        assert (out/'previous/version').read_text()=='1'
print('PASS update rollback, legacy cleanup, three backups per profile, manual and symlink exclusions')
