-- Customer data deletion (Settings "Delete my data" and 7 days after uninstall).
-- HubSpot and Mindbody records are not touched; only what this app stores.

-- Set when a revoked HubSpot refresh token shows the app was uninstalled.
-- Cleared on reinstall. The retention cron deletes tenants 7 days after this.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS uninstalled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_tenants_uninstalled_at
  ON tenants(uninstalled_at)
  WHERE uninstalled_at IS NOT NULL;

-- One transaction: webhook_deliveries uses ON DELETE SET NULL, so those rows
-- (which can hold encrypted payloads) are deleted explicitly before the tenant.
-- Every other tenant table cascades from tenants.
CREATE OR REPLACE FUNCTION public.delete_tenant(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM webhook_deliveries WHERE tenant_id = p_tenant_id;
  DELETE FROM tenants WHERE id = p_tenant_id;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_tenant(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_tenant(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.delete_tenant(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.delete_tenant(UUID) TO service_role;
