CREATE SEQUENCE public.ledger_records_seq;

CREATE TABLE public.ledger_records (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  id text NOT NULL,
  collection text NOT NULL,
  payload text NOT NULL,
  deleted boolean NOT NULL DEFAULT false,
  updated_at bigint NOT NULL,
  seq bigint NOT NULL DEFAULT nextval('public.ledger_records_seq'),
  PRIMARY KEY (user_id, id),
  CONSTRAINT ledger_records_payload_size CHECK (length(payload) <= 400000),
  CONSTRAINT ledger_records_id_size CHECK (length(id) <= 100 AND length(collection) <= 40)
);

CREATE INDEX ledger_records_user_seq_idx ON public.ledger_records (user_id, seq);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledger_records TO authenticated;
GRANT ALL ON public.ledger_records TO service_role;
GRANT USAGE ON SEQUENCE public.ledger_records_seq TO authenticated, service_role;

ALTER TABLE public.ledger_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their ledger records" ON public.ledger_records
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their ledger records" ON public.ledger_records
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their ledger records" ON public.ledger_records
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners erase their ledger records" ON public.ledger_records
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- Newest change wins; every accepted write gets a fresh sequence number so other devices can pull it.
CREATE FUNCTION public.ledger_records_stamp() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.updated_at < OLD.updated_at THEN
    RETURN NULL;
  END IF;
  NEW.seq := nextval('public.ledger_records_seq');
  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_records_stamp BEFORE INSERT OR UPDATE ON public.ledger_records
  FOR EACH ROW EXECUTE FUNCTION public.ledger_records_stamp();