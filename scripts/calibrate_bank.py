# Berechnet aus der SwingScan-Profibank (GolfDB) Median und Streuung je (Ereignis, Messwert)
# und rechnet die SwingScan-Regeln für Kopfbewegung auf Torsolängen um.
# Nutzt SwingScan-Code (MIT) unverändert. Aufruf: python calibrate_bank.py <swingscan_repo> <out.json> <view>=<bank.parquet> ...
import sys, json, math, statistics
repo, out = sys.argv[1], sys.argv[2]
sys.path.insert(0, repo + '/src')
import yaml
from swingscan.compare.pro_bank import ProBank
from swingscan.compare.diff import _compute_probank_metrics, _circular_mean_deg, _circular_stdev_deg, _ANGULAR_METRICS, _METRIC_NAMES
from swingscan.metrics.angles import torso_length

result = {'source': 'SwingScan pro bank built from GolfDB 160px clips (CC BY-NC 4.0), driver, non-slow-motion', 'views': {}}
for arg in sys.argv[3:]:
    view, path = arg.split('=')
    swings = [s for part in path.split(',') for s in ProBank.load(part) if s.handedness == 'right']
    metrics = _compute_probank_metrics(ProBank.from_rows(swings))
    torso = statistics.median(torso_length(s.event_poses[0]) for s in swings)
    stats = {}
    for ev in swings[0].event_names:
        stats[ev] = {}
        for m in _METRIC_NAMES:
            vals = []
            for s in swings:
                p = metrics[s.swing_id].by_event(__import__('swingscan.phases.events', fromlist=['SwingEvent']).SwingEvent[ev])
                v = getattr(p, m) if p else float('nan')
                if m == 'head_movement':
                    t = torso_length(s.event_poses[0]); v = v / t if t > 1e-6 else float('nan')
                if isinstance(v, (int, float)) and not math.isnan(v): vals.append(float(v))
            if not vals: continue
            if m in _ANGULAR_METRICS:
                med = _circular_mean_deg(vals); sd = _circular_stdev_deg(vals, med)
            else:
                med = statistics.median(vals); sd = statistics.pstdev(vals)
            stats[ev][m] = {'median': round(med, 4), 'stdev': round(sd, 4), 'n': len(vals), 'angular': m in _ANGULAR_METRICS}
    result['views'][view] = {'n_swings': len(swings), 'torso_norm_median': round(torso, 4), 'stats': stats}

rules = yaml.safe_load(open(repo + '/configs/feedback_rules.yaml'))['rules']
t_face = result['views'].get('face', {}).get('torso_norm_median')
for r in rules:
    r.pop('message_template', None)
    if r['metric'] == 'head_movement' and t_face:
        r['threshold_original'] = r['threshold']; r['threshold'] = round(r['threshold'] / t_face, 4)
result['rules_face'] = rules
json.dump(result, open(out, 'w'), indent=1)
print({v: (d['n_swings'], d['torso_norm_median']) for v, d in result['views'].items()})
