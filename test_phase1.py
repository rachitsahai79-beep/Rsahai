"""
Phase 1 Quick Test - Verify core functionality
Run: python test_phase1.py
"""

import sys
import subprocess
from pathlib import Path

def check_files():
    """Verify all required files exist"""
    required_files = [
        'app.py',
        'requirements.txt',
        'services/db.py',
        'services/audit_service.py',
        'services/entries_service.py',
        'api/entries.py',
        'api/settings.py',
        'api/summary.py',
        'api/health.py',
        'static/index.html',
        'static/css/style.css',
        'static/css/grid.css',
        'static/js/utils.js',
        'static/js/api.js',
        'static/js/app.js',
        'static/js/entries.js',
        'static/js/expenses.js',
        'static/js/inflows.js',
        'static/js/settings.js',
        'static/js/audit.js',
    ]

    print("✓ Checking files...")
    missing = []
    for f in required_files:
        if not Path(f).exists():
            missing.append(f)

    if missing:
        print(f"❌ Missing files:")
        for f in missing:
            print(f"   - {f}")
        return False
    else:
        print(f"✓ All {len(required_files)} required files found")
        return True


def check_imports():
    """Verify Python imports work"""
    print("\n✓ Checking Python imports...")

    try:
        import fastapi
        import sqlalchemy
        import pydantic
        print("✓ FastAPI, SQLAlchemy, Pydantic installed")
        return True
    except ImportError as e:
        print(f"❌ Missing dependency: {e}")
        print("  Run: pip install -r requirements.txt")
        return False


def test_database():
    """Test database initialization"""
    print("\n✓ Testing database...")

    try:
        # Import after checking files
        sys.path.insert(0, str(Path.cwd()))
        from services.db import init_db, SessionLocal, Entry, Settings

        # Initialize DB
        init_db()
        print("✓ Database initialized")

        # Test session
        db = SessionLocal()
        db.close()
        print("✓ Database connection successful")
        return True

    except Exception as e:
        print(f"❌ Database error: {e}")
        return False


def check_app_structure():
    """Verify app structure"""
    print("\n✓ Checking app structure...")

    try:
        sys.path.insert(0, str(Path.cwd()))
        import app
        from api import health, entries, settings, summary

        print("✓ All route modules importable")
        print("✓ FastAPI app created")
        return True

    except Exception as e:
        print(f"❌ App structure error: {e}")
        return False


def main():
    print("=" * 60)
    print("Cash Flow Tracker - Phase 1 Quick Test")
    print("=" * 60)

    tests = [
        ("Files", check_files),
        ("Imports", check_imports),
        ("Database", test_database),
        ("App Structure", check_app_structure),
    ]

    results = []
    for name, test_fn in tests:
        try:
            result = test_fn()
            results.append((name, result))
        except Exception as e:
            print(f"\n❌ {name} test failed: {e}")
            results.append((name, False))

    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)

    passed = sum(1 for _, result in results if result)
    total = len(results)

    for name, result in results:
        status = "✓ PASS" if result else "❌ FAIL"
        print(f"{status}: {name}")

    print(f"\nResult: {passed}/{total} tests passed")

    if passed == total:
        print("\n✓ Phase 1 Foundation Ready!")
        print("\nTo start the app:")
        print("  python app.py")
        print("\nThen open: http://localhost:8000")
        return 0
    else:
        print("\n❌ Some tests failed. Please fix errors above.")
        return 1


if __name__ == '__main__':
    sys.exit(main())
