import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, call
import world


class ClientTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(tmp.name)
        self.api = self.start(patch("world.api"))
        self.start(patch.dict(os.environ, TOKENHUB_API_KEY="test"))
        self.start(patch("world.build_opener", side_effect=AssertionError("network forbidden")))

    def start(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def test_preview(self):
        world.main(["dawn", "--prompt", "云"])
        self.api.assert_not_called()
        self.assertFalse(Path("worlds").exists())

    def test_no_second_post(self):
        self.api.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            world.main(["dawn", "--prompt", "云", "--submit"])
        with self.assertRaises(FileExistsError):
            world.main(["dawn", "--prompt", "云", "--submit"])
        self.api.assert_called_once()

    def test_resume(self):
        row = {"position_info": '{"scale":1}', "scene_url":"signed", "mesh_simplified_url":"mesh"}
        ok = {"status":"succeeded", "data":[row]}
        self.api.side_effect = [{"id":"xyz"}, ok, ok]
        with patch("world.download") as fetch:
            world.main(["dawn", "--prompt", "云", "--submit"])
            world.main(["dawn", "--resume"])
            self.assertEqual(fetch.call_count, 4)
        self.assertEqual(self.api.call_args_list, [
            call("/world2-scene", {"prompt":"云", "model":"hy-world2-scene"}),
            call("/tasks/xyz"), call("/tasks/xyz")])
        self.assertEqual(json.loads(Path("worlds/dawn/position.json").read_text()), {"scale":1})

    def test_poll(self):
        self.api.side_effect = [{"status":s} for s in ("queued", "running", "failed")]
        waits = []
        with self.assertRaises(ValueError):
            world.poll("abc", sleep=waits.append)
        self.assertEqual(waits, [5, 5])

    def test_asset_origin(self):
        with self.assertRaises(ValueError):
            world.download("https://myqcloud.com.example.com/x", Path("scene.spz"))
