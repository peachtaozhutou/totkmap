import io, plistlib, tempfile, unittest, sys
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import bridge_manager as m

class Compatibility(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base=Path(tmp.name).resolve()
        old=m.OUT
        self.addCleanup(setattr,m,'OUT',old)
        m.OUT=self.base
        self.game=self.base/'Test.app'
        (self.game/'Contents/MacOS').mkdir(parents=True)

    def write(self,n,version='1.4.3',commit='abcdef1'):
        identifier,exe,target,_,_=m.EDITION[n]
        binary=self.game/'Contents/MacOS'/exe
        binary.touch()
        binary.chmod(0o700)
        main=self.game/'Contents/Resources/totk/rewritten'/target/'main.patched.bin'
        main.parent.mkdir(parents=True,exist_ok=True)
        main.touch()
        (self.game/'Contents/Info.plist').write_bytes(plistlib.dumps(dict(
            CFBundleIdentifier=identifier,CFBundleExecutable=exe,
            CFBundleShortVersionString=version,MNGSourceCommit=commit)))

    def test_refresh_icon_without_compiling(self):
        for n in (1,2,3):
            self.write(n)
            resources=self.game/'Contents/Resources'
            if n==3:
                (resources/'totk/second-quest').mkdir()
                (resources/'totk/second-quest/manifest.tsv').write_text('quest')
            info=m.metadata(self.game)
            info['CFBundleIconFile']='AppIcon.icns' if n==2 else 'AppIcon'
            (self.game/'Contents/Info.plist').write_bytes(plistlib.dumps(info))
            app=m.OUT/m.EDITION[n][3]
            binary=app/'Contents/MacOS'/m.EDITION[n][1]
            binary.parent.mkdir(parents=True)
            binary.touch()
            (app/'Contents/Info.plist').write_bytes(plistlib.dumps(dict(CFBundleIconFile='Map')))
            with patch.object(m,'verify'),patch.object(m.sp,'run'),patch.object(m,'source',side_effect=AssertionError):
                for revision in (1,2):
                    data=bytes([n,revision])
                    (resources/'AppIcon.icns').write_bytes(data)
                    m.prepare(self.game,n,False,io.StringIO())
                    self.assertEqual(m.metadata(app)['CFBundleIconFile'],'Game')
                    self.assertEqual((app/'Contents/Resources/Game.icns').read_bytes(),data)
                    self.assertEqual(m.prepare(self.game,n,False,io.StringIO()),'匹配成功')

                if n==3:
                    for suffix in ('old','new'):
                        tools=dict(MNGBuildPython='/python/'+suffix,MNGSourceRepo='/src/'+suffix)
                        (self.game/'Contents/Info.plist').write_bytes(plistlib.dumps(
                            dict(info,**tools,MNGWorkFolder='/private/work')))
                        m.prepare(self.game,n,False,io.StringIO())
                        self.assertEqual(m.blueprint_tools(m.metadata(app),n),tools)
                        self.assertNotIn('MNGWorkFolder',m.metadata(app))
                        self.assertEqual(m.prepare(self.game,n,False,io.StringIO()),'匹配成功')

    def test_blocked(self):
        for n in (1,2):
            self.write(n,'1.5.0')
            with self.assertRaisesRegex(ValueError,'游戏版本变化'):
                m.prepare(self.game,n,False,io.StringIO())
            self.write(n)
            with self.assertRaises(ValueError): m.inspect(self.game,3-n)
            self.write(n,commit='bad input')
            with self.assertRaises(ValueError): m.inspect(self.game,n)

    def test_failed_build_keeps_old(self):
        for n in (1,2):
            self.write(n)
            old=m.OUT/m.EDITION[n][3]
            old.mkdir()
            (old/'sentinel').touch()
            with patch.object(m,'source',return_value=self.base),patch.object(
                m,'compile_bridge',side_effect=ValueError('changed API')):
                with self.assertRaisesRegex(ValueError,'changed API'):
                    m.prepare(self.game,n,False,io.StringIO())
            self.assertTrue((old/'sentinel').exists())
            with self.assertRaises(FileNotFoundError): m.install(self.base/'missing',old)
            self.assertTrue((old/'sentinel').exists())

    def test_quest_worktree(self):
        repo=self.base/'quest-src'
        (repo/'games/totk').mkdir(parents=True)
        (repo/'games/totk/Makefile').touch()
        (repo/'.git').write_text('gitdir: ../MacNativeGames/.git/worktrees/quest-src')
        info=dict(MNGSourceRepo=str(repo),MNGSourceCommit='a30d573',CFBundleIdentifier=m.EDITION[3][0])
        with patch.object(m,'BASE',self.base/'TOTKMapMac'),patch.object(m,'CACHE',self.base/'cache'),patch.object(m.sp,'check_output',return_value='a30d573'+'0'*33):
            self.assertEqual(m.source(info),repo/'games/totk')
            with self.assertRaises(ValueError): m.source(dict(info,MNGSourceCommit='49d35cd'))
            with self.assertRaises(ValueError): m.source(dict(info,CFBundleIdentifier=m.EDITION[2][0]))

    def test_quest_overlay_identity(self):
        root=self.game/'Contents/Resources/totk'
        mod=root/'second-quest/manifest.tsv'
        build=root/'extracted/tk2/romfs-patches/manifest.tsv'
        name='UI/LayoutArchive/Common.Product.140.Nin_Ounce_NVN2.blarc.zs'
        mod.parent.mkdir(parents=True)
        build.parent.mkdir(parents=True)
        mod.write_text(f'{name}\t1\tmod\tstock\n')
        self.assertIsNone(m.quest_conflict(self.game))
        build.write_text(f'{name}\t1\tbuild\tstock\n')
        first=m.quest_conflict(self.game)
        self.assertEqual(first[0],name)
        mod.write_text(f'{name}\t1\tmodified\tstock\n')
        self.assertNotEqual(first,m.quest_conflict(self.game))
        mod.write_text(f'{name}\t1\tmerged\tbuild\n')
        self.assertIsNone(m.quest_conflict(self.game))
        mod.write_text(f'{name}\t1\tunknown\tother\n')
        with self.assertRaises(ValueError): m.quest_conflict(self.game)

    def test_mismatched_source(self):
        repo=self.base/('a'*64)
        (repo/'games/totk').mkdir(parents=True)
        (repo/'games/totk/Makefile').touch()
        (repo/'.mng-source-commit').write_text('1234567')
        with patch.object(m,'CACHE',self.base):
            self.assertEqual(m.source(dict(MNGSourceCommit='1234567')),repo/'games/totk')
            with self.assertRaises(ValueError): m.source(dict(MNGSourceCommit='7654321'))

if __name__=='__main__': unittest.main()
