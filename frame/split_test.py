from pathlib import Path
import trimesh as tm
def split():
    out=Path(__file__).parent/'out'
    pieces=sorted(tm.load(out/'snap_test.stl').split(),key=lambda m:m.centroid[0])
    for name,m in zip(('test_male','test_female','test_hook'),pieces):
        m.apply_translation([-m.bounds[:,0].mean(),-m.bounds[:,1].mean(),-m.bounds[0,2]])
        m.export(str(out/(name+'.stl')))
if __name__=='__main__':split()
