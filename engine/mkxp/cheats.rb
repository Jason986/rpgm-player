# In-game cheat menu for RPG Maker XP, VX and VX Ace. The engine loads this before the
# game's own scripts. It hooks Graphics.update and only touches game classes once they exist.
module RPCheats
  KEY = :F11
  @god = @walk = @quiet = false
  @open = @held = @patched = false
  class << self
    attr_reader :god

    def ready?
      defined?(Game_Actor) && $game_party && $game_player && $data_system && $game_map && $game_map.map_id.to_i > 0 ? true : false
    end

    def talking?
      m = $game_message
      return true if m && (m.respond_to?(:busy?) ? m.busy? : m.respond_to?(:visible) && m.visible)
      t = $game_temp
      t && t.respond_to?(:message_window_showing) && t.message_window_showing ? true : false
    end

    def patch
      return if @patched || !defined?(Game_Actor)
      @patched = true
      shield = Module.new do
        def hp=(v); super unless RPCheats.god && hp && v < hp; end
        def mp=(v); super unless RPCheats.god && mp && v < mp; end
        def sp=(v); super unless RPCheats.god && sp && v < sp; end
        def tp=(v); super unless RPCheats.god && tp && v < tp; end
      end
      [:hp, :mp, :sp, :tp].each { |n| shield.send(:remove_method, "#{n}=") unless Game_Actor.method_defined?("#{n}=") }
      Game_Actor.send(:prepend, shield)
    end

    def tick
      return if @open
      down = (Input.pressex?(KEY) rescue false) || (Input.press?(Input::L) && Input.press?(Input::R))
      if down && !@held
        @held = true
        open
      elsif !down
        @held = false
      end
      return unless $game_player
      patch if @god
      patch_records if !@records && $game_system && !rooms.empty?
      $game_player.instance_variable_set(:@through, true) if @walk
      $game_player.instance_variable_set(:@encounter_count, 999) if @quiet
    end

    def party
      p = $game_party
      p.respond_to?(:all_members) ? p.all_members : p.respond_to?(:members) ? p.members : p.actors
    end

    def fighting?
      return $game_party.in_battle if $game_party.respond_to?(:in_battle)
      return $game_temp.in_battle if $game_temp && $game_temp.respond_to?(:in_battle)
      false
    end

    def heal
      party.each { |a| a.recover_all }
      "Everyone is healed"
    end

    def level(a, by)
      v = [[a.level + by, 1].max, 99].min
      a.respond_to?(:change_level) ? a.change_level(v, false) : a.level = v
      a.recover_all if by > 0
    end

    def kinds
      [["Items", $data_items, :item], ["Weapons", $data_weapons, :weapon], ["Armor", $data_armors, :armor]]
    end

    def count(thing, kind)
      return $game_party.item_number(thing) if $game_party.method(:item_number).arity == 1 && !xp?
      $game_party.send("#{kind}_number", thing.id)
    end

    def give(thing, kind, n)
      xp? ? $game_party.send("gain_#{kind}", thing.id, n) : $game_party.gain_item(thing, n)
    end

    def xp?
      $game_party.respond_to?(:gain_weapon) && $game_party.respond_to?(:weapon_number)
    end

    def win
      return "You are not in a battle" unless fighting?
      foes = $game_troop.respond_to?(:members) ? $game_troop.members : $game_troop.enemies
      foes.each { |e| e.instance_variable_set(:@immortal, false); e.hp = 0 }
      "Enemies are at 0 HP. Finish this turn"
    end

    def save
      return "You can't save during a battle" if fighting?
      return "Finish this conversation, then save" if talking?
      if defined?(SceneManager) then SceneManager.call(Scene_Save)
      elsif defined?(Scene_File) && Scene_File.instance_method(:initialize).arity == 3 then $scene = Scene_File.new(true, false, false)
      else $scene = Scene_Save.new
      end
      :close
    end

    # ---- Gallery ----
    # A recollection room is a map where each scene is an event with a locked and an unlocked page.
    # Those pages often go by the same records as the story, so the records stay as they are and
    # only read as "unlocked" while the player is in that room (see gallery.js for MV and MZ).
    ROOM = /galler|recollect|reminisc|replay|\balbum\b|memories|memory (room|hall)|scenes? (room|select|viewer|archive|theat)|\bcg[ _-]?(room|mode|view|list)|\u56DE\u60F3|\u30AE\u30E3\u30E9\u30EA\u30FC|\u9451\u8CDE|[\u601D\u60F3]\u3044\u51FA|\u753B\u5ECA|\u756B\u5ECA|\u76F8\u518C|\u9274\u8D4F/i
    UNLOCKS = /galler|recollect|reminisc|\bcg[ _-]?\d|\bcg\b|\u56DE\u60F3|\u30AE\u30E3\u30E9\u30EA\u30FC|\u9451\u8CDE/i
    LOCKED = /\b(locked|not unlocked|haven't (seen|unlocked))\b|\u672A\u89E3\u653E|\u672A\u958B\u653E/i
    OPENED = /\b(unlocked|watch|replay|review)\b|\u518D\u751F|\u95B2\u89A7|\u56DE\u60F3/i
    SAYS = [101, 102, 117, 231, 261, 355]   # text, choices, common event, picture, movie, script

    def words(s)
      t = s.to_s.dup.force_encoding("UTF-8")
      t.valid_encoding? ? t : ""
    end

    def data(name)
      @ext ||= %w[rvdata2 rvdata rxdata].find { |e| load_data("Data/MapInfos.#{e}") rescue nil }
      load_data("Data/#{name}.#{@ext}")
    end

    def text_of(page)
      page.list.select { |c| c.code == 401 || c.code == 101 || c.code == 102 }.map { |c| words([c.parameters[0]].flatten.join(" ")) }.join(" ")
    end

    def gated?(page)
      c = page.condition
      c.switch1_valid || c.switch2_valid || c.variable_valid || c.self_switch_valid
    end

    def open_page(ev)
      (ev.pages.size - 1).downto(1) { |i| g = ev.pages[i]; return i if g.trigger <= 2 && gated?(g) && g.list.any? { |c| SAYS.include?(c.code) } }
      nil
    end

    def branches?(ev)
      ev.pages.any? { |g| g.trigger <= 2 && g.list.any? { |c| c.code == 111 && c.parameters[0].to_i <= 2 } && g.list.any? { |c| c.code == 411 } && text_of(g) =~ LOCKED }
    end

    def plan(id)
      want = { :s => {}, :v => {}, :self => {} }
      own = { :s => {}, :v => {}, :self => {} }
      seen = []
      uses = lambda do |list, ev|
        list.each do |c|
          a = c.parameters
          case c.code
          when 121 then (a[0]..a[1]).each { |i| own[:s][i] = true } if ev || a[2] == 1
          when 122 then (a[0]..a[1]).each { |i| own[:v][i] = true }
          when 103 then own[:v][a[0]] = true
          when 123 then own[:self][[ev, a[0]]] = true if ev
          when 117
            ce = $data_common_events[a[0]]
            if ce && !seen.include?(a[0])
              seen << a[0]
              uses.call(ce.list, nil)
            end
          end
        end
      end
      events = data(format("Map%03d", id)).events
      events.each do |n, ev|
        ev.pages.each do |g|
          uses.call(g.list, n)
          next if g.trigger <= 2
          c = g.condition
          own[:s][c.switch1_id] = true if c.switch1_valid
          own[:s][c.switch2_id] = true if c.switch2_valid
          own[:v][c.variable_id] = true if c.variable_valid
        end
      end
      $data_common_events.compact.each { |ce| own[:s][ce.switch_id] = true if ce.trigger > 0 }
      least = lambda { |v, n| want[:v][v] = n if n.is_a?(Integer) && n > (want[:v][v] || -1) }
      same = {}
      events.each do |n, ev|
        last = open_page(ev)
        next unless last || branches?(ev)
        ev.pages.each_with_index do |g, i|
          c = g.condition
          if last && i > 0 && i <= last
            want[:s][c.switch1_id] = true if c.switch1_valid
            want[:s][c.switch2_id] = true if c.switch2_valid
            least.call(c.variable_id, c.variable_value) if c.variable_valid
            want[:self][[id, n, c.self_switch_ch]] = true if c.self_switch_valid
          end
          g.list.each do |c|
            a = c.parameters
            next unless c.code == 111
            want[:s][a[1]] = true if a[0] == 0
            least.call(a[1], a[3] + (a[4] == 3 ? 1 : 0)) if a[0] == 1 && a[2] == 0 && (a[4] == 1 || a[4] == 3)
            (same[a[1]] ||= []) << a[3] if a[0] == 1 && a[2] == 0 && a[4] == 0
            want[:self][[id, n, a[1]]] = true if a[0] == 2 && !own[:self][[n, a[1]]]
          end
        end
      end
      same.each { |v, list| want[:v][v] ||= list[0] if list.uniq.size == 1 }
      own[:s].each_key { |i| want[:s].delete(i) }
      own[:v].each_key { |i| want[:v].delete(i) }
      want
    end

    # The rooms switched on are kept with the save, by name too, as an updated game can renumber maps.
    def rooms
      $game_system.instance_variable_get(:@rp_rooms) || {}
    end

    def room
      return nil if @planning || !$game_system || !$game_map || rooms.empty?
      id = $game_map.map_id
      return nil unless rooms[id]
      @plans ||= {}
      unless @plans[id]
        @planning = true
        begin
          @infos ||= data("MapInfos")
          @plans[id] = @infos[id] && rooms[id] == words(@infos[id].name) ? plan(id) : {}
        ensure
          @planning = false
        end
      end
      @plans[id].empty? ? nil : @plans[id]
    end

    def patch_records
      return if @records || !defined?(Game_SelfSwitches)
      @records = true
      truth = lambda { |kind| Module.new { define_method(:[]) { |k| v = super(k); v || !(r = RPCheats.room) ? v : r[kind][k] || v } } }
      Game_Switches.send(:prepend, truth.call(:s))
      Game_SelfSwitches.send(:prepend, truth.call(:self))
      Game_Variables.send(:prepend, Module.new { def [](k); v = super; r = v.is_a?(Numeric) && RPCheats.room; n = r && r[:v][k]; n && v < n ? n : v; end })
      $game_map.need_refresh = true if $game_map
    end

    def galleries
      return @found if @found
      on, off, list = {}, {}, []
      look = lambda { |cs| cs.each { |c| (c.parameters[0]..c.parameters[1]).each { |i| (c.parameters[2] == 0 ? on : off)[i] = true } if c.code == 121 } }
      $data_common_events.compact.each { |ce| look.call(ce.list) }
      @infos ||= data("MapInfos")
      @infos.each_with_index do |(id, info), at|
        @busy.call("Looking for the gallery: #{at} of #{@infos.size} maps") if @busy && at % 10 == 0
        map = data(format("Map%03d", id)) rescue next
        many = marked = 0
        spot = nil
        map.events.each_value do |ev|
          ev.pages.each { |g| look.call(g.list) }
          last = open_page(ev)
          split = branches?(ev)
          next unless last || split
          many += 1
          spot ||= [ev.x, [ev.y + 1, map.height - 1].min]
          marked += 1 if split || (text_of(ev.pages[0]) =~ LOCKED && text_of(ev.pages[last]) =~ OPENED)
        end
        title = map.respond_to?(:display_name) ? words(map.display_name) : ""
        name = words(info.name)
        list << [id, title == "" ? name : title, name, spot] if marked > 2 || (many > 1 && "#{name} #{title}" =~ ROOM)
      end
      names = $data_system.switches || []
      ids = on.keys.reject { |i| off[i] }.select { |i| words(names[i]) =~ UNLOCKS }
      @found = [list, ids]
    end

    def travel(id, x, y, dir)
      scene = defined?(SceneManager) ? SceneManager.scene : $scene
      return "Go back to the map first" unless scene.is_a?(Scene_Map) && !talking? && !fighting?
      if $game_player.respond_to?(:reserve_transfer) then $game_player.reserve_transfer(id, x, y, dir)
      else
        t = $game_temp
        t.player_new_map_id, t.player_new_x, t.player_new_y, t.player_new_direction = id, x, y, dir
        t.player_transferring = true
      end
      :close
    end

    def gallery
      list, ids = galleries
      out = []
      back = $game_system.instance_variable_get(:@rp_back)
      if back && back[0] != $game_map.map_id
        out << ["Go back to where you were", nil, lambda { |n|
          next unless n == :ok
          r = travel(*back)
          $game_system.instance_variable_set(:@rp_back, nil) if r == :close
          r
        }]
      end
      list.each do |id, title, name, spot|
        out << ["Unlock: #{title}", lambda { rooms[id] ? "On" : "Off" }, lambda { |n|
          patch_records
          now = rooms.dup
          now[id] ? now.delete(id) : now[id] = name
          $game_system.instance_variable_set(:@rp_rooms, now)
          $game_map.need_refresh = true
          "Your story isn't changed, only this room"
        }]
        next if !spot || id == $game_map.map_id
        out << ["Visit: #{title}", nil, lambda { |n|
          next unless n == :ok
          was = [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction]
          r = travel(id, spot[0], spot[1], 8)
          $game_system.instance_variable_set(:@rp_back, was) if r == :close && !back
          r
        }]
      end
      unless ids.empty?
        out << ["Turn on #{ids.size} gallery switches", nil, lambda { |n|
          next unless n == :ok
          ids.each { |i| $game_switches[i] = true }
          $game_map.need_refresh = true
          "Turned on. These are part of your save"
        }]
      end
      out << ["No gallery found in this game", nil, lambda { |n| nil }] if out.empty?
      [:page, "Gallery", out]
    end

    # A row is [label, value or nil, action]. The action gets :ok or a number to add.
    def main
      on = lambda { |v| v ? "On" : "Off" }
      [
        ["Gold", lambda { $game_party.gold.to_s }, lambda { |n| $game_party.gain_gold(n == :ok ? 10000 : n * 1000); nil }],
        ["Heal everyone", nil, lambda { |n| heal if n == :ok }],
        ["No damage, free skills", lambda { on.call(@god) }, lambda { |n| @god = !@god; patch; nil }],
        ["Walk through walls", lambda { on.call(@walk) }, lambda { |n| @walk = !@walk; $game_player.instance_variable_set(:@through, @walk); nil }],
        ["No random battles", lambda { on.call(@quiet) }, lambda { |n| @quiet = !@quiet; $game_player.instance_variable_set(:@encounter_count, @quiet ? 999 : 60); nil }],
        ["Gallery", ">", lambda { |n| gallery if n == :ok }],
        ["Win this battle", nil, lambda { |n| win if n == :ok }],
        ["Levels", ">", lambda { |n| [:page, "Levels", party.map { |a| [a.name.to_s, lambda { a.level.to_s }, lambda { |k| level(a, k == :ok ? 1 : k); nil }] }] if n == :ok }],
        *kinds.map { |title, data, kind|
          [title, ">", lambda { |n| [:page, title, (data || []).compact.select { |t| t.name.to_s != "" }.map { |t| [t.name.to_s, lambda { count(t, kind).to_s }, lambda { |k| give(t, kind, k == :ok ? 1 : k); nil }] }] if n == :ok }]
        },
        ["Switches", ">", lambda { |n| [:page, "Switches", names($data_system.switches) { |i| [lambda { on.call($game_switches[i]) }, lambda { |k| $game_switches[i] = !$game_switches[i]; $game_map.need_refresh = true if $game_map; nil }] }] if n == :ok }],
        ["Variables", ">", lambda { |n| [:page, "Variables", names($data_system.variables) { |i| [lambda { $game_variables[i].to_s }, lambda { |k| $game_variables[i] = $game_variables[i] + (k == :ok ? 1 : k) if $game_variables[i].is_a?(Numeric); $game_map.need_refresh = true if $game_map; nil }] }] if n == :ok }],
        ["Save now", nil, lambda { |n| save if n == :ok }]
      ]
    end

    def names(list)
      out = []
      (list || []).each_with_index { |s, i| next if i == 0; v, act = yield(i); out << [format("%04d %s", i, s), v, act] if s.to_s != "" }
      out
    end

    def open
      @open = true
      patch if ready?
      w, h = (Graphics.width rescue 640), (Graphics.height rescue 480)
      pic = Bitmap.new(w, h)
      pic.font = Font.new
      pic.font.name = "WenQuanYi Micro Hei"
      pic.font.size = 22
      pic.font.bold = pic.font.italic = false
      pic.font.color = Color.new(255, 255, 255)
      (pic.font.shadow = false) rescue nil
      (pic.font.outline = false) rescue nil
      # Cutscenes often fade the whole screen out, which would hide the menu too.
      dim = Graphics.brightness rescue nil
      Graphics.brightness = 255 if dim
      spr = Sprite.new
      spr.bitmap = pic
      spr.z = 2_000_000
      line, rows = 28, (h - 92) / 28
      stack = [ready? ? ["Cheats", main, 0] : ["Start or load a game first", [["Close", nil, lambda { |n| :close }]], 0]]
      @busy = lambda do |t|
        pic.fill_rect(0, h - 40, w, 40, Color.new(12, 20, 70))
        pic.draw_text(16, h - 36, w - 32, 30, t)
        Graphics.rp_update
      end
      note = nil
      fresh = true
      hold = 0
      loop do
        title, list, at = stack.last
        if fresh
          pic.clear
          pic.fill_rect(0, 0, w, h, Color.new(12, 20, 70, 235))
          pic.fill_rect(0, 40, w, 2, Color.new(255, 255, 255, 160))
          pic.draw_text(16, 6, w - 32, 30, title)
          top = [[at - rows / 2, list.size - rows].min, 0].max
          list[top, rows].each_with_index do |r, i|
            y = 48 + i * line
            pic.fill_rect(8, y, w - 16, line, Color.new(255, 90, 78, 220)) if top + i == at
            v = r[1].respond_to?(:call) ? (r[1].call rescue "?") : r[1]
            pic.draw_text(18, y, w - 200, line, r[0])
            pic.draw_text(w - 178, y, 160, line, v, 2) if v
          end
          pic.draw_text(18, 48, w - 36, line, "Nothing here") if list.empty?
          pic.draw_text(16, h - 36, w - 32, 30, note || "Left/Right: 1   L/R: 10   A: choose   B: back")
          fresh = false
        end
        Graphics.rp_update
        Input.update
        if Input.trigger?(Input::B)
          stack.pop
          note = nil
          fresh = true
          break if stack.empty?
          next
        end
        next if list.empty?
        step = Input.repeat?(Input::DOWN) ? 1 : Input.repeat?(Input::UP) ? -1 : 0
        if step != 0
          stack.last[2] = (at + step) % list.size
          note = nil
          fresh = true
          next
        end
        go = Input.trigger?(Input::C) ? :ok : Input.repeat?(Input::RIGHT) ? 1 : Input.repeat?(Input::LEFT) ? -1 : nil
        go ||= Input.repeat?(Input::R) ? 10 : Input.repeat?(Input::L) ? -10 : nil unless Input.press?(Input::L) && Input.press?(Input::R)
        next unless go
        fresh = true
        begin
          res = list[at][2].call(go)
        rescue StandardError => e
          res = "This game doesn't allow that (#{e.class})"
        end
        break if res == :close
        if res.is_a?(Array) then stack.push([res[1], res[2], 0]); note = nil
        elsif res.is_a?(String) then note = res
        end
      end
      Input.update
    ensure
      spr.dispose if spr
      pic.dispose if pic
      Graphics.brightness = dim if dim
      @open = false
      @held = true
    end
  end
end

module Graphics
  class << self
    alias_method :rp_update, :update
    def update(*a)
      r = rp_update(*a)
      begin
        RPCheats.tick
      rescue StandardError => e
        $stderr.puts "cheat menu: #{e.class} #{e.message}"
      end
      r
    end
  end
end
