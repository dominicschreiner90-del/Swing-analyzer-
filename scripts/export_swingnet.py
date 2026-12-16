# Exportiert SwingNet (GolfDB, CC BY-NC 4.0) nach ONNX und prüft es gegen PyTorch.
import sys, numpy as np, torch, torch.nn as nn
golfdb, weights, out = sys.argv[1:4]
sys.path.insert(0, golfdb)
from MobileNetV2 import MobileNetV2

class SwingNet(nn.Module):
    def __init__(self):
        super().__init__()
        net = MobileNetV2(width_mult=1.0)
        self.cnn = nn.Sequential(*list(net.children())[0][:19])
        self.rnn = nn.LSTM(1280, 256, 1, batch_first=True, bidirectional=True)
        self.lin = nn.Linear(512, 9)
    def forward(self, x):  # x: [T,3,160,160]
        c = self.cnn(x).mean(3).mean(2)
        r, _ = self.rnn(c.unsqueeze(0))
        return torch.softmax(self.lin(r)[0], dim=1)  # [T,9]

m = SwingNet()
sd = torch.load(weights, map_location='cpu', weights_only=False)['model_state_dict']
missing = m.load_state_dict(sd, strict=True)
m.eval()
x = torch.randn(64, 3, 160, 160)
torch.onnx.export(m, (x,), out, input_names=['frames'], output_names=['probs'],
                  dynamic_axes={'frames': {0: 'T'}, 'probs': {0: 'T'}}, opset_version=17, dynamo=False)
import onnxruntime as ort
s = ort.InferenceSession(out)
for T in (64, 37):
    xx = torch.randn(T, 3, 160, 160)
    a = m(xx).detach().numpy(); b = s.run(None, {'frames': xx.numpy()})[0]
    print(T, 'max diff', float(np.abs(a - b).max()))
