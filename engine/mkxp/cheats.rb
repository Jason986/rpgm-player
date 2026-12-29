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

    # A row is [label, value or nil, action]. The action gets :ok or a number to add.
    def main
      on = lambda { |v| v ? "On" : "Off" }
      [
        ["Gold", lambda { $game_party.gold.to_s }, lambda { |n| $game_party.gain_gold(n == :ok ? 10000 : n * 1000); nil }],
        ["Heal everyone", nil, lambda { |n| heal if n == :ok }],
        ["No damage, free skills", lambda { on.call(@god) }, lambda { |n| @god = !@god; patch; nil }],
        ["Walk through walls", lambda { on.call(@walk) }, lambda { |n| @walk = !@walk; $game_player.instance_variable_set(:@through, @walk); nil }],
        ["No random battles", lambda { on.call(@quiet) }, lambda { |n| @quiet = !@quiet; $game_player.instance_variable_set(:@encounter_count, @quiet ? 999 : 60); nil }],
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
