-- ============================================================
-- SakuHarian — Seed 10 Tantangan Keuangan, 10 Self-Reward,
-- dan 5 Target Finansial Bulanan ke public.user_profiles
-- (Tanpa mengubah skema 9 tabel Supabase; aman dijalankan ulang)
-- ============================================================

with preset as (
  select
    '[
      {"id":"ch_disiplin_mencatat","title":"Disiplin Mencatat","description":"Catat transaksi 7 hari berturut-turut","kind":"streak","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":30,"status":"active"},
      {"id":"ch_no_impulsive","title":"No Impulsive Buying","description":"Tidak membeli barang impulsif selama 7 hari","kind":"custom","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":30,"status":"active"},
      {"id":"ch_weekly_budget","title":"Weekly Budget Control","description":"Pengeluaran maksimal Rp250.000/minggu","kind":"budget_cap","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":40,"status":"active"},
      {"id":"ch_no_jajan","title":"No Jajan Berlebihan","description":"Jajan maksimal Rp25.000/minggu","kind":"budget_cap","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":25,"status":"active"},
      {"id":"ch_makan_hemat","title":"Masak atau Makan Hemat","description":"Pilih makanan hemat selama 5 hari","kind":"custom","targetValue":5,"currentValue":0,"unitLabel":"hari","rewardPoints":25,"status":"active"},
      {"id":"ch_no_nongkrong","title":"No Nongkrong Challenge","description":"Tidak nongkrong selama 7 hari","kind":"custom","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":30,"status":"active"},
      {"id":"ch_digital_detox","title":"Digital Detox Shopping","description":"Tidak checkout belanja online selama 7 hari","kind":"custom","targetValue":7,"currentValue":0,"unitLabel":"hari","rewardPoints":25,"status":"active"},
      {"id":"ch_saving_50k","title":"Saving Challenge","description":"Sisihkan Rp50.000","kind":"custom","targetValue":50000,"currentValue":0,"unitLabel":"Rp","rewardPoints":40,"status":"active"},
      {"id":"ch_financial_review","title":"Financial Review","description":"Evaluasi seluruh transaksi mingguan","kind":"custom","targetValue":1,"currentValue":0,"unitLabel":"kali","rewardPoints":30,"status":"active"},
      {"id":"ch_monthly_cap","title":"Monthly Spending Cap","description":"Pengeluaran maksimal Rp1.000.000 per bulan","kind":"budget_cap","targetValue":1,"currentValue":0,"unitLabel":"bulan","rewardPoints":100,"status":"active"}
    ]'::jsonb as challenges,
    '[
      {"id":"rw_ngopi_favorit","title":"Ngopi Favorit","costAmount":15000,"unlockType":"points","requiredPoints":50,"claimed":false,"note":"Nikmati segelas kopi favorit setelah konsisten mencatat.","color":"#d97706"},
      {"id":"rw_jajan_favorit","title":"Jajan Favorit","costAmount":20000,"unlockType":"points","requiredPoints":60,"claimed":false,"note":"Camilan favorit pilihanmu tanpa rasa bersalah.","color":"#ea580c"},
      {"id":"rw_movie_time","title":"Movie Time","costAmount":35000,"unlockType":"points","requiredPoints":100,"claimed":false,"note":"Nonton film pilihan atau sewa film favorit di akhir pekan.","color":"#4f46e5"},
      {"id":"rw_nongkrong_spesial","title":"Nongkrong Spesial","costAmount":40000,"unlockType":"points","requiredPoints":120,"claimed":false,"note":"Quality time santai bareng teman dekat sesuai budget.","color":"#0284c7"},
      {"id":"rw_grooming_day","title":"Grooming Day","costAmount":50000,"unlockType":"points","requiredPoints":150,"claimed":false,"note":"Potong rambut, perawatan diri, atau relaksasi ringan.","color":"#0d9488"},
      {"id":"rw_beli_buku","title":"Beli Buku","costAmount":50000,"unlockType":"points","requiredPoints":150,"claimed":false,"note":"Tambah wawasan dengan buku baru incaranmu.","color":"#059669"},
      {"id":"rw_makan_enak","title":"Makan Enak","costAmount":50000,"unlockType":"points","requiredPoints":150,"claimed":false,"note":"Traktir diri sendiri menu makanan favorit spesial.","color":"#e11d48"},
      {"id":"rw_upgrade_outfit","title":"Upgrade Outfit","costAmount":100000,"unlockType":"points","requiredPoints":300,"claimed":false,"note":"Tambahan item fashion atau pakaian yang sudah direncanakan.","color":"#7c3aed"},
      {"id":"rw_mini_trip","title":"Mini Trip","costAmount":150000,"unlockType":"points","requiredPoints":450,"claimed":false,"note":"Jalan-jalan singkat pelepas penat di akhir pekan.","color":"#0891b2"},
      {"id":"rw_wishlist_reward","title":"Wishlist Reward","costAmount":200000,"unlockType":"points","requiredPoints":600,"claimed":false,"note":"Tebus barang wishlist impian hasil disiplin finansialmu.","color":"#f59e0b"}
    ]'::jsonb as rewards
)
update public.user_profiles up
set
  gamification = jsonb_set(
    jsonb_set(
      jsonb_set(
        coalesce(up.gamification, '{}'::jsonb),
        '{challenges}',
        (
          select coalesce(jsonb_agg(item), '[]'::jsonb)
          from (
            select elem as item
            from jsonb_array_elements(coalesce(up.gamification->'challenges', '[]'::jsonb)) elem
            union all
            select p_elem as item
            from preset, jsonb_array_elements(preset.challenges) p_elem
            where not exists (
              select 1
              from jsonb_array_elements(coalesce(up.gamification->'challenges', '[]'::jsonb)) existing
              where existing->>'id' = p_elem->>'id'
                 or lower(coalesce(existing->>'title', '')) = lower(p_elem->>'title')
            )
          ) merged_ch
        ),
        true
      ),
      '{rewards}',
      (
        select coalesce(jsonb_agg(item), '[]'::jsonb)
        from (
          select elem as item
          from jsonb_array_elements(coalesce(up.gamification->'rewards', '[]'::jsonb)) elem
          union all
          select p_elem as item
          from preset, jsonb_array_elements(preset.rewards) p_elem
          where not exists (
            select 1
            from jsonb_array_elements(coalesce(up.gamification->'rewards', '[]'::jsonb)) existing
            where existing->>'id' = p_elem->>'id'
               or lower(coalesce(existing->>'title', '')) = lower(p_elem->>'title')
          )
        ) merged_rw
      ),
      true
    ),
    '{starterPackV2Applied}',
    'true'::jsonb,
    true
  ),
  introspection = coalesce(up.introspection, '{}'::jsonb) || jsonb_build_object(
    'spendingCapAmount', 1000000,
    'autoInvestMonthlyAmount', 100000,
    'monthlyExtraSavingsTarget', 100000
  );

-- Pastikan setiap akun juga memiliki dompet "Cash" (tunai) jika belum ada
insert into public.wallets (
  id, user_id, name, kind, workspace, initial_balance, color, account_hint, card_skin_id, card_last4
)
select
  'w_cash',
  up.user_id,
  'Cash',
  'tunai',
  'pribadi',
  0,
  '#059669',
  'Uang tunai di dompet fisik',
  'cash_tunai',
  'CASH'
from public.user_profiles up
where not exists (
  select 1
  from public.wallets w
  where w.user_id = up.user_id
    and (w.kind = 'tunai' or lower(w.name) like '%cash%')
)
on conflict (user_id, id) do nothing;
