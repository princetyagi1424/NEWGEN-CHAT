-- CYPHER: richer realtime invalidation payloads for notifications
-- Safe to re-run. Includes conversation_id + sender_id so clients can notify correctly.

CREATE OR REPLACE FUNCTION public.notify_user_realtime(
  p_user_id UUID,
  p_resource TEXT,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, realtime
AS $$
DECLARE
  v_session RECORD;
  v_body JSONB;
BEGIN
  IF p_resource NOT IN ('messages', 'friend_requests', 'conversations') THEN
    RAISE EXCEPTION 'Unsupported realtime resource';
  END IF;

  v_body := jsonb_build_object('resource', p_resource) || COALESCE(p_payload, '{}'::jsonb);

  FOR v_session IN
    SELECT channel_token
    FROM public.realtime_session_channels
    WHERE user_id = p_user_id AND expires_at > NOW()
  LOOP
    PERFORM realtime.send(
      v_body,
      'refresh',
      'user:' || v_session.channel_token,
      FALSE
    );
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_user_realtime(UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.broadcast_message_invalidation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_conversation_id UUID;
  v_sender_id UUID;
  v_member RECORD;
  v_payload JSONB;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_conversation_id := OLD.conversation_id;
    v_sender_id := OLD.sender_id;
  ELSE
    v_conversation_id := NEW.conversation_id;
    v_sender_id := NEW.sender_id;
  END IF;

  v_payload := jsonb_build_object(
    'conversation_id', v_conversation_id,
    'sender_id', v_sender_id
  );

  FOR v_member IN
    SELECT user_id FROM public.conversation_members WHERE conversation_id = v_conversation_id
  LOOP
    PERFORM public.notify_user_realtime(v_member.user_id, 'messages', v_payload);
  END LOOP;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
REVOKE ALL ON FUNCTION public.broadcast_message_invalidation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS message_realtime_invalidation ON public.messages;
CREATE TRIGGER message_realtime_invalidation
AFTER INSERT OR UPDATE OR DELETE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.broadcast_message_invalidation();
