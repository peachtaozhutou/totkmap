"""Rebuild the Switch 1 entry using the source revision recorded by MNG."""
from pathlib import Path
import sys
import bridge_manager

if __name__=='__main__':
    default=Path(__file__).resolve().parents[2]/'王国之泪Switch1版本/app/Tears of the Kingdom.app'
    sys.argv=[sys.argv[0],'1',sys.argv[1] if len(sys.argv)>1 else str(default),'--force']
    bridge_manager.main()
