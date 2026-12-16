import sys, json
repo, bankp, out = sys.argv[1:4]
sys.path.insert(0, repo + '/src')
from swingscan.compare.pro_bank import ProBank
from swingscan.compare.diff import _compute_probank_metrics
from swingscan.metrics.angles import torso_length
sw = list(ProBank.load(bankp))[:3]
mets = _compute_probank_metrics(ProBank.from_rows(sw))
fx = []
for s in sw:
    poses = [[[float(k[0]), float(k[1]), float(k[3])] for k in p.image_keypoints] for p in s.event_poses]
    ms = [p.as_dict() for p in mets[s.swing_id].phases]
    t = torso_length(s.event_poses[0])
    for m in ms: m['head_movement'] = m['head_movement'] / t
    fx.append({'poses': poses, 'metrics': ms})
json.dump(fx, open(out, 'w'))
