"""Exercise the optional schema on the disposable cluster. Roll everything back."""
import unittest
from pathlib import Path

import psycopg
from localdb import dsn


class AccountPolicies(unittest.TestCase):
    def test_two_tenants(self):
        # Test stand-ins for Supabase's JWT context, only inside this transaction.
        db = psycopg.connect(dsn())
        q = db.execute
        try:
            q("create role anon; create role authenticated; create schema auth")
            q("create table auth.users(id uuid primary key)")
            q("""create function auth.uid() returns uuid language sql stable as
               $$ select current_setting('request.jwt.claim.sub', true)::uuid $$""")
            q("grant usage on schema auth to authenticated")
            q("grant usage on schema public to authenticated, anon")
            schema = Path("accounts.sql").read_text()
            q(schema[schema.index('create table'):schema.index('commit;')])
            a, b = ['10000000-0000-4000-8000-00000000000'+i for i in '12']
            q("insert into auth.users values (%s),(%s)", (a, b))

            def tenant(uid):
                q("set local role authenticated")
                q("select set_config('request.jwt.claim.sub',%s,true)", (uid,))

            def denied(sql):
                with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                    with db.transaction():
                        q(sql)

            q("set local role anon")
            denied("select * from public.study_profiles")
            denied("select public.erase_study_account()")
            tenant(a)
            q("insert into public.study_profiles(revision,data) values(1,'{}')")
            tenant(b)
            self.assertEqual(q("select * from public.study_profiles").fetchall(), [])
            denied(f"insert into public.study_profiles(owner,revision,data) values('{a}',1,'{{}}')")
            q("insert into public.study_profiles(revision,data) values(1,'{}')")
            self.assertEqual(q("update public.study_profiles set revision=2 where owner=%s", (a,)).rowcount, 0)
            self.assertEqual(q("update public.study_profiles set revision=2 where revision=1").rowcount, 1)
            self.assertEqual(q("update public.study_profiles set revision=3 where revision=1").rowcount, 0)
            q("select public.erase_study_account()")
            self.assertEqual(q("select * from public.study_profiles").fetchall(), [])
            with self.assertRaises(psycopg.errors.ForeignKeyViolation):
                with db.transaction():
                    q("insert into public.study_profiles(revision,data) values(1,'{}')")
            q("reset role")
            self.assertEqual(q("select id::text from auth.users").fetchall(), [(a,)])
            self.assertEqual(q("select owner::text,revision from public.study_profiles").fetchall(), [(a,1)])
        finally:
            db.rollback()
            db.close()
