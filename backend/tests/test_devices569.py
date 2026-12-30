"""Synthetic seller sessions against a private, disposable SQLite file."""
import json
import unittest
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from finance569.history389 import RevisionConflict
from finance569.service import FinanceService


SHOP = ('one', 'ozon', '7100')
SECOND = ('two', 'wildberries', '7200')
OLD = '["0","120,50","15"]'
NEW = '["10","120,50","15"]'
EDIT = '["20","120,50","15"]'


def key(uid):
    channel = sha256(json.dumps([uid, *SHOP]).encode()).hexdigest()
    scope = sha256(('cost-v1:' + channel).encode()).hexdigest()
    return 'owner239:' + json.dumps([scope, 'ozon', 'one', '2026-05-01/2026-05-31'])


class Devices569(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / 'devices.db'
        self.sessions = {'phone': ('seller', [SHOP, SECOND]), 'desk': ('seller', [SHOP]),
                         'other': ('other', [SHOP])}
        self.service = FinanceService(self.path, self.sessions.get)
        self.key = key('seller')

    def device(self, token):
        client = self.service.connect(token)
        self.addCleanup(client.close)
        return client

    def test_scope_revoked(self):
        phone = self.device('phone')
        phone.put(self.key, OLD)
        shops = self.sessions['phone'][1]
        shops.reverse()
        self.assertEqual(phone.read(), {self.key: OLD})
        shops.remove(SHOP)
        with self.assertRaises(PermissionError):
            phone.put(self.key, NEW)
        self.assertEqual(self.device('phone').read(), {})
        shops.append(SHOP)
        with self.assertRaises(PermissionError):
            phone.read()
        self.assertEqual(self.device('phone').read(), {self.key: OLD})

    def test_logout_and_close(self):
        phone, desk = self.device('phone'), self.device('desk')
        desk.put(self.key, OLD)
        del self.sessions['phone']
        with self.assertRaises(PermissionError):
            phone.read()
        with self.assertRaises(PermissionError):
            self.service.connect('phone')
        self.assertEqual(desk.read(), {self.key: OLD})
        desk.close()
        with self.assertRaises(PermissionError):
            desk.put(self.key, NEW)

    def test_wrong_owner_same_store(self):
        phone, other = self.device('phone'), self.device('other')
        phone.put(self.key, OLD)
        self.assertEqual(other.read(), {})
        with self.assertRaises(PermissionError):
            other.put(self.key, NEW)
        other.put(key('other'), EDIT)
        self.sessions['phone'] = ('other', [SHOP, SECOND])
        with self.assertRaises(PermissionError):
            phone.read()
        self.assertEqual(self.device('desk').read(), {self.key: OLD})
        self.assertEqual(other.read(), {key('other'): EDIT})

    def test_conflict_requires_explicit_refresh(self):
        phone, desk = self.device('phone'), self.device('desk')
        self.assertEqual(phone.put(self.key, OLD), 1)
        self.assertEqual(desk.read(), {self.key: OLD})
        self.assertEqual(phone.put(self.key, NEW), 2)
        for _ in range(2):
            with self.assertRaises(RevisionConflict):
                desk.put(self.key, EDIT)
        self.assertEqual(desk.read(), {self.key: NEW})
        self.assertEqual(desk.put(self.key, EDIT), 3)
        self.assertEqual(phone.read(), {self.key: EDIT})

    def test_restart_preserves_revision_not_device_state(self):
        phone = self.device('phone')
        phone.put(self.key, OLD)
        phone.close()
        self.service = FinanceService(self.path, self.sessions.get)
        desk = self.device('desk')
        with self.assertRaises(RevisionConflict):
            desk.put(self.key, NEW)
        self.assertEqual(desk.read(), {self.key: OLD})
        self.assertEqual(desk.put(self.key, NEW), 2)


if __name__ == '__main__':
    unittest.main()
