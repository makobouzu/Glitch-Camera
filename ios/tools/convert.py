"""Turns YOLOX-S (Megvii, Apache License 2.0) into Core ML models that only answer one question: where are people?
Run by .github/workflows/model.yml. In: a 384x640 picture (People) or a 640x384 picture (PeopleWide). Out: N rows of x, y, width, height (centre, 0...1), score as a person, best score as anything else."""
import hashlib, os, sys, urllib.request
import coremltools as ct, numpy as np, torch
sys.path.insert(0, 'YOLOX')
from yolox.exp import get_exp
from yolox.utils import replace_module
from yolox.models.network_blocks import SiLU

URL = 'https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_s.pth'
data = urllib.request.urlopen(URL).read()
assert hashlib.sha256(data).hexdigest() == 'f55ded7181e1b0c13285c56e7790b8f0e8f8db590fe4edb37f0b7f345c913a30', 'the weights have changed'
open('yolox_s.pth', 'wb').write(data)
net = get_exp(None, 'yolox-s').get_model()
net.load_state_dict(torch.load('yolox_s.pth', map_location='cpu', weights_only=False)['model']); net.eval()
net = replace_module(net, torch.nn.SiLU, SiLU); net.head.decode_in_inference = False

class People(torch.nn.Module):
    def __init__(self, H, W):
        super().__init__(); self.net = net; grid, stride = [], []
        for s in (8, 16, 32):
            y, x = torch.meshgrid(torch.arange(H // s), torch.arange(W // s), indexing='ij')
            grid.append(torch.stack((x, y), -1).reshape(-1, 2)); stride.append(torch.full((grid[-1].shape[0], 1), s))
        self.register_buffer('grid', torch.cat(grid).float()); self.register_buffer('stride', torch.cat(stride).float())
        self.register_buffer('size', torch.tensor([[float(W), float(H)]]))
    def forward(self, x):
        o = self.net(x)[0]
        xy = (o[:, 0:2] + self.grid) * self.stride / self.size
        wh = torch.exp(o[:, 2:4]) * self.stride / self.size
        return torch.cat((xy, wh, o[:, 4:5] * o[:, 5:6], o[:, 4:5] * o[:, 6:].amax(1, keepdim=True)), 1)

for name, H, W in (('People', 640, 384), ('PeopleWide', 384, 640)):
    path = f'../GlitchCamera/{name}.mlpackage'
    if os.path.exists(path): continue
    model = People(H, W).eval(); x = torch.randint(0, 255, (1, 3, H, W)).float()
    with torch.no_grad(): traced = torch.jit.trace(model, x); print(model(x).shape)
    m = ct.convert(traced, convert_to='mlprogram', minimum_deployment_target=ct.target.iOS17, compute_precision=ct.precision.FLOAT16,
                   inputs=[ct.ImageType(name='image', shape=(1, 3, H, W), scale=1.0, color_layout=ct.colorlayout.BGR)], outputs=[ct.TensorType(name='people', dtype=np.float32)])
    m.author = 'YOLOX by Megvii, converted for Glitch Camera'; m.license = 'Apache License 2.0'; m.short_description = 'Finds people (YOLOX-S, COCO)'
    m.save(path)
