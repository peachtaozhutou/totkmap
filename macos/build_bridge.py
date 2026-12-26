"""Rebuild the Switch 2 entry using the source revision recorded by MNG."""
from pathlib import Path
import sys
import bridge_manager

if __name__=='__main__':
    default=Path(__file__).resolve().parents[1]/'Tears of the Kingdom NS2.app'
    sys.argv=[sys.argv[0],'2',sys.argv[1] if len(sys.argv)>1 else str(default),'--force']
    bridge_manager.main()
