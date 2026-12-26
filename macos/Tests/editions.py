"""Check the installed app selectors without launching either game."""
from pathlib import Path
import subprocess, tempfile
base=Path(__file__).resolve().parents[1]
src=(base/'Sources/main.swift').read_text()
body=src[src.index('    var edition:Int'):src.index('    func refreshPicker()')]
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'main.swift'
    path.write_text('''import Foundation
let root=URL(fileURLWithPath:CommandLine.arguments[1])
let suite="test."+UUID().uuidString
let defaults=UserDefaults(suiteName:suite)!
defer {defaults.removePersistentDomain(forName:suite)}
'''+body+'''
precondition(edition==2)
for n in [1,2,3] {
    let url=gameURL(n)
    precondition(identify(url)==n && compatibility(url,n) != .blocked)
    if n==3 {precondition(compatibility(url,n) == .ready)}
    defaults.set(url,forKey:"gameURL"+String(n))
    defaults.set(n,forKey:"gameEdition")
    precondition(edition==n && identify(gameURL(edition))==n)
    precondition(identify(bridgeURL(n))==nil)
    let copy=URL(fileURLWithPath:CommandLine.arguments[2]).appendingPathComponent("sample-\\(n).app")
    let contents=copy.appendingPathComponent("Contents")
    try FileManager.default.createDirectory(at:contents.appendingPathComponent("MacOS"),withIntermediateDirectories:true)
    let meta=contents.appendingPathComponent("Info.plist")
    let info=NSMutableDictionary(contentsOf:url.appendingPathComponent("Contents/Info.plist"))!
    let exe=info["CFBundleExecutable"] as! String
    try FileManager.default.createSymbolicLink(at:contents.appendingPathComponent("MacOS/"+exe),withDestinationURL:url.appendingPathComponent("Contents/MacOS/"+exe))
    info["MNGSourceCommit"]="1122334"
    precondition(info.write(to:meta,atomically:true))
    precondition(compatibility(copy,n) == .rebuild)
    info["CFBundleShortVersionString"]="1.5.0"
    precondition(info.write(to:meta,atomically:true))
    precondition(compatibility(copy,n) == .blocked)
    print("PASS",editionName(n),"ready / rebuild / blocked")
}
precondition(identify(root.appendingPathComponent("王国地图.app"))==nil)
''')
    subprocess.run(['swift','-module-cache-path','/tmp/mngmodule',path,base.parent,tmp],check=True)
