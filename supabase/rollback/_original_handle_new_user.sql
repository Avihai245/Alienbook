CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  base_handle text;
  final_handle text;
BEGIN
  base_handle := COALESCE(
    NULLIF(new.raw_user_meta_data->>'handle', ''),
    split_part(new.email, '@', 1)
  );
  -- ensure uniqueness on profiles.handle
  final_handle := base_handle;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = final_handle) THEN
    final_handle := base_handle || '_' || left(new.id::text, 6);
  END IF;

  INSERT INTO public.profiles (id, handle, display_name, onboarding_complete)
  VALUES (
    new.id,
    final_handle,
    COALESCE(NULLIF(new.raw_user_meta_data->>'display_name', ''), base_handle),
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$function$;
