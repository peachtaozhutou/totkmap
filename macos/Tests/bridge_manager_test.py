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

    def test_mismatched_source(self):
        repo=self.base/('a'*64)
        (repo/'games/totk').mkdir(parents=True)
        (repo/'games/totk/Makefile').touch()
        (repo/'.mng-source-commit').write_text('1234567')
        with patch.object(m,'CACHE',self.base):
            self.assertEqual(m.source(dict(MNGSourceCommit='1234567')),repo/'games/totk')
            with self.assertRaises(ValueError): m.source(dict(MNGSourceCommit='7654321'))

if __name__=='__main__': unittest.main()
